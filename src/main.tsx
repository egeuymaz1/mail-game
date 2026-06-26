import React from 'react';
import ReactDOM from 'react-dom/client';
import InboxLost from './game/InboxLost';
import './styles.css';

ReactDOM.createRoot(document.getElementById('app')!).render(
  <React.StrictMode>
    <InboxLost />
  </React.StrictMode>
);
