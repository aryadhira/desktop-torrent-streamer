import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

export default function BackButton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  const navigate = useNavigate();
  const location = useLocation();

  // HashRouter assigns key 'default' to the first entry in the session history,
  // meaning there is nothing to go back to.
  if (location.key === 'default') return null;

  return (
    <button
      type="button"
      className={`btn btn-secondary back-button ${className}`.trim()}
      style={style}
      onClick={() => navigate(-1)}
      aria-label="Go back"
    >
      ← Back
    </button>
  );
}
