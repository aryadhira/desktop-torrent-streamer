import React from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import Home from './routes/Home.js';
import Detail from './routes/Detail.js';
import Player from './routes/Player.js';
import Downloads from './routes/Downloads.js';
import Settings from './routes/Settings.js';
import BackButton from './components/BackButton.js';

export default function App() {
  const location = useLocation();
  const isPlayer = location.pathname.startsWith('/player/');

  return (
    <div className="app">
      {!isPlayer && (
        <nav className="sidebar">
          <div className="sidebar-brand">TorrentStream</div>
          <ul>
            <li className={location.pathname === '/' ? 'active' : ''}>
              <Link to="/">Home</Link>
            </li>
            <li className={location.pathname === '/downloads' ? 'active' : ''}>
              <Link to="/downloads">Downloads</Link>
            </li>
            <li className={location.pathname === '/settings' ? 'active' : ''}>
              <Link to="/settings">Settings</Link>
            </li>
          </ul>
        </nav>
      )}
      <main className={isPlayer ? 'full-page' : 'content'}>
        {!isPlayer && (
          <div style={{ marginBottom: 16 }}>
            <BackButton />
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/detail/:id" element={<Detail />} />
          <Route path="/player/:infoHash" element={<Player />} />
          <Route path="/downloads" element={<Downloads />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}