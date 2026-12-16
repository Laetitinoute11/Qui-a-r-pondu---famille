const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));
app.get("/health", (_, res) => res.json({ ok: true }));

const rooms = new Map();
const makeCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({length: 6}, () => chars[Math.floor(Math.random()*chars.length)]).join("");
  } while (rooms.has(code));
  return code;
};
const id = () => crypto.randomBytes(8).toString("hex");
const safePlayers = room => [...room.players.values()].map(p => ({
  id: p.id, name: p.name, score: p.score, connected: p.connected
}));
const publicState = room => ({
  code: room.code, phase: room.phase, hostId: room.hostId,
  players: safePlayers(room), round: room.round,
  question: room.questions[room.round] || "",
  answers: room.phase === "voting" || room.phase === "results"
    ? room.answerOrder.map(a => ({ id: a.id, text: a.text })) : [],
  results: room.phase === "results" ? room.results : null,
  totalRounds: room.questions.length
});
const sendState = room => io.to(room.code).emit("state", publicState(room));
const err = (socket, message) => socket.emit("notice", { type: "error", message });

io.on("connection", socket => {
  socket.on("createRoom", ({name, questions}) => {
    name = String(name || "").trim().slice(0, 24);
    const qs = Array.isArray(questions) ? questions.map(q => String(q).trim()).filter(Boolean).slice(0, 50) : [];
    if (!name) return err(socket, "Indique ton prénom ou pseudo.");
    if (!qs.length) return err(socket, "Ajoute au moins une question.");
    const code = makeCode(), playerId = id();
    const room = {
      code, hostId: playerId, players: new Map([[playerId, {id:playerId, name, score:0, connected:true, socketId:socket.id}]]),
      questions: qs, round: 0, phase: "lobby", answers: new Map(), answerOrder: [],
      votes: new Map(), results: null
    };
    rooms.set(code, room);
    socket.join(code); socket.data.room = code; socket.data.player = playerId;
    socket.emit("joined", {code, playerId});
    sendState(room);
  });

  socket.on("joinRoom", ({code, name}) => {
    code = String(code || "").trim().toUpperCase();
    name = String(name || "").trim().slice(0, 24);
    const room = rooms.get(code);
    if (!room) return err(socket, "Code de partie introuvable.");
    if (room.phase !== "lobby") return err(socket, "La partie a déjà commencé.");
    if (!name) return err(socket, "Indique ton prénom ou pseudo.");
    if ([...room.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()))
      return err(socket, "Ce prénom/pseudo est déjà utilisé dans cette partie.");
    const playerId = id();
    room.players.set(playerId, {id:playerId, name, score:0, connected:true, socketId:socket.id});
    socket.join(code); socket.data.room = code; socket.data.player = playerId;
    socket.emit("joined", {code, playerId});
    sendState(room);
  });

  socket.on("startGame", () => {
    const room = rooms.get(socket.data.room);
    if (!room || socket.data.player !== room.hostId) return err(socket, "Seul l'organisateur peut lancer la partie.");
    if (room.phase !== "lobby" || room.players.size < 3) return err(socket, "Il faut au moins 3 joueurs pour commencer.");
    beginRound(room);
  });

  socket.on("submitAnswer", ({text}) => {
    const room = rooms.get(socket.data.room), playerId = socket.data.player;
    if (!room || room.phase !== "answering" || !room.players.has(playerId)) return;
    text = String(text || "").trim().slice(0, 300);
    if (!text) return err(socket, "Écris une réponse avant de valider.");
    if (room.answers.has(playerId)) return err(socket, "Ta réponse est déjà enregistrée.");
    room.answers.set(playerId, {id:id(), playerId, text});
    socket.emit("answerSaved");
    if (room.answers.size === room.players.size) openVoting(room);
    else sendState(room);
  });

  socket.on("submitVotes", ({votes}) => {
    const room = rooms.get(socket.data.room), voterId = socket.data.player;
    if (!room || room.phase !== "voting" || room.votes.has(voterId)) return;
    if (!votes || typeof votes !== "object") return err(socket, "Votes invalides.");
    const clean = {};
    for (const answer of room.answerOrder) {
      const chosen = String(votes[answer.id] || "");
      if (!room.players.has(chosen) || chosen === voterId) return err(socket, "Vote invalide : tu ne peux pas voter pour toi-même.");
      clean[answer.id] = chosen;
    }
    room.votes.set(voterId, clean);
    socket.emit("voteSaved");
    if (room.votes.size === room.players.size) reveal(room);
    else sendState(room);
  });

  socket.on("nextRound", () => {
    const room = rooms.get(socket.data.room);
    if (!room || socket.data.player !== room.hostId || room.phase !== "results") return;
    if (room.round + 1 >= room.questions.length) {
      room.phase = "finished"; sendState(room);
    } else {
      room.round++; beginRound(room);
    }
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.room), player = room?.players.get(socket.data.player);
    if (player) { player.connected = false; sendState(room); }
  });
});

function beginRound(room) {
  room.phase = "answering"; room.answers = new Map(); room.answerOrder = [];
  room.votes = new Map(); room.results = null; sendState(room);
}
function openVoting(room) {
  room.answerOrder = [...room.answers.values()].map(a => ({...a})).sort(() => Math.random() - 0.5);
  room.phase = "voting"; sendState(room);
}
function reveal(room) {
  const totals = {};
  const revealed = room.answerOrder.map(a => {
    const author = room.players.get(a.playerId);
    let correct = 0;
    for (const [voterId, ballot] of room.votes.entries()) {
      if (ballot[a.id] === a.playerId) {
        correct++;
        room.players.get(voterId).score++;
      }
    }
    totals[a.id] = correct;
    return { id:a.id, text:a.text, authorName:author.name, correctVotes:correct };
  });
  room.results = { answers: revealed, leaderboard: safePlayers(room).sort((a,b) => b.score-a.score) };
  room.phase = "results"; sendState(room);
}

server.listen(PORT, () => console.log(`Qui a répondu ? écoute sur ${PORT}`));
