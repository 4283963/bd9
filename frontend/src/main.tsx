import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { RaceCourse } from './three/RaceCourse';
import { DataPanel } from './components/DataPanel';
import { useWebSocket } from './hooks/useWebSocket';
import { ManualControl } from './components/ManualControl';
import { useSimulationStore } from './store/useSimulationStore';
import { AccidentType } from './types/paddle';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080/api/ws';
const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080';

function App() {
  useWebSocket(WS_URL);
  const accident = useSimulationStore((state) => state.accident);
  const resolveAccident = useSimulationStore((state) => state.resolveAccident);
  const [accidentDuration, setAccidentDuration] = useState(0);

  useEffect(() => {
    if (!accident.isActive) {
      setAccidentDuration(0);
      return;
    }

    const interval = setInterval(() => {
      setAccidentDuration(Math.floor((Date.now() - accident.startTime) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [accident.isActive, accident.startTime]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleResolveAccident = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/accident/resolve/default`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      const result = await response.json();
      console.log('Resolve accident result:', result);
      resolveAccident();
    } catch (error) {
      console.error('Failed to resolve accident:', error);
      resolveAccident();
    }
  };

  const handleTriggerAccident = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/accident/trigger/default`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      const result = await response.json();
      console.log('Trigger accident result:', result);
    } catch (error) {
      console.error('Failed to trigger accident:', error);
    }
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <Canvas shadows dpr={[1, 2]} gl={{ antialias: true, alpha: false }}>
        <color attach="background" args={['#87CEEB']} />
        <RaceCourse />
      </Canvas>

      {accident.isActive && (
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              padding: '12px 20px',
              background: 'linear-gradient(90deg, #dc2626 0%, #ef4444 50%, #dc2626 100%)',
              color: '#ffffff',
              zIndex: 1000,
              animation: 'accidentPulse 1s ease-in-out infinite',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 4px 20px rgba(220, 38, 38, 0.6)',
              borderBottom: '3px solid #fbbf24',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '28px' }}>🚨</span>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 'bold' }}>
                  紧急事故！{accident.accidentType === AccidentType.LINE_JAM ? '设备卡线' : '传感器故障'}
                </div>
                <div style={{ fontSize: '13px', opacity: 0.9 }}>
                  {accident.message}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', opacity: 0.8 }}>持续时间</div>
                <div style={{ fontSize: '24px', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>
                  {formatDuration(accidentDuration)}
                </div>
              </div>
              {accident.data && (
                <div style={{ textAlign: 'right', fontSize: '12px' }}>
                  <div>左桨: <strong>{accident.data.left_force.toFixed(0)}N</strong></div>
                  <div>右桨: <strong>{accident.data.right_force.toFixed(0)}N</strong></div>
                </div>
              )}
              <button
                onClick={handleResolveAccident}
                style={{
                  padding: '10px 20px',
                  background: '#fbbf24',
                  color: '#1f2937',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#f59e0b';
                  e.currentTarget.style.transform = 'scale(1.05)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#fbbf24';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
              >
                ✅ 解除报警
              </button>
            </div>
          </div>

          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              pointerEvents: 'none',
              border: '8px solid rgba(220, 38, 38, 0)',
              animation: 'borderFlash 0.5s ease-in-out infinite',
              zIndex: 999,
            }}
          />
        </>
      )}

      <DataPanel />
      <ManualControl onTriggerAccident={handleTriggerAccident} onResolveAccident={handleResolveAccident} />

      <style>{`
        @keyframes accidentPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.85; }
        }
        @keyframes borderFlash {
          0%, 100% { border-color: rgba(220, 38, 38, 0); }
          50% { border-color: rgba(220, 38, 38, 0.6); }
        }
      `}</style>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
