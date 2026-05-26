const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const lobbies = {};

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

wss.on('connection', (ws) => {
  let playerId = null;
  let lobbyId = null;

  ws.on('message', (message) => {
    const data = JSON.parse(message);
    
    if (data.type === 'create') {
      playerId = 'u_' + Math.random().toString(36).slice(2, 8);
      lobbyId = data.lobby;
      if (!lobbies[lobbyId]) lobbies[lobbyId] = { players: [] };
      lobbies[lobbyId].players.push({ id: playerId, name: data.name, ws: ws, host: true });
      ws.send(JSON.stringify({ type: 'created', playerId, lobby: lobbyId }));
      broadcastPlayers(lobbyId);
    }
    
    if (data.type === 'join') {
      playerId = 'u_' + Math.random().toString(36).slice(2, 8);
      lobbyId = data.lobby;
      if (!lobbies[lobbyId]) {
        ws.send(JSON.stringify({ type: 'error', text: 'Лобби не найдено' }));
        return;
      }
      lobbies[lobbyId].players.push({ id: playerId, name: data.name, ws: ws, host: false });
      ws.send(JSON.stringify({ type: 'joined', playerId, lobby: lobbyId }));
      broadcastPlayers(lobbyId);
    }
    
    if (data.lobby && lobbies[data.lobby]) {
      lobbies[data.lobby].players.forEach(p => {
        if (p.ws !== ws && p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(JSON.stringify(data));
        }
      });
    }
  });

  ws.on('close', () => {
    if (lobbyId && lobbies[lobbyId]) {
      lobbies[lobbyId].players = lobbies[lobbyId].players.filter(p => p.ws !== ws);
      if (lobbies[lobbyId].players.length === 0) delete lobbies[lobbyId];
      else broadcastPlayers(lobbyId);
    }
  });
});

function broadcastPlayers(lobbyId) {
  const lobby = lobbies[lobbyId];
  if (!lobby) return;
  const playersList = lobby.players.map(p => ({ id: p.id, name: p.name, host: p.host }));
  lobby.players.forEach(p => {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(JSON.stringify({ type: 'players', players: playersList }));
    }
  });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('🎮 Server running on port ' + PORT));
