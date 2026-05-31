import { useSimulationStore } from '../store/useSimulationStore';

export function DataPanel() {
  const paddleData = useSimulationStore((state) => state.paddleData);
  const isConnected = useSimulationStore((state) => state.isConnected);
  const waterResistance = useSimulationStore((state) => state.waterResistance);
  const speedKmh = useSimulationStore((state) => state.speedKmh);
  const boatState = useSimulationStore((state) => state.boatState);

  const greenIntensity = Math.min(waterResistance / 500, 1);
  const resistanceColor = `rgb(${Math.round(50 + (1 - greenIntensity) * 200)}, ${Math.round(50 + greenIntensity * 200)}, 50)`;

  return (
    <div style={{
      position: 'absolute',
      top: 20,
      left: 20,
      backgroundColor: 'rgba(10, 10, 20, 0.85)',
      color: 'white',
      padding: '20px',
      borderRadius: '12px',
      minWidth: '280px',
      backdropFilter: 'blur(10px)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
      zIndex: 100,
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '16px',
        paddingBottom: '12px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
      }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
          训练数据监控
        </h2>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <div style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            backgroundColor: isConnected ? '#4ade80' : '#ef4444',
            animation: isConnected ? 'pulse 2s infinite' : 'none',
          }} />
          <span style={{ fontSize: '12px', opacity: 0.8 }}>
            {isConnected ? '已连接' : '断开'}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <DataItem label="左桨力度" value={paddleData?.left_force.toFixed(1) || '0.0'} unit="N" />
        <DataItem label="右桨力度" value={paddleData?.right_force.toFixed(1) || '0.0'} unit="N" />
        <DataItem label="桨频" value={paddleData?.frequency.toFixed(1) || '0.0'} unit="Hz" />
        <DataItem label="平均力度" value={paddleData?.average_force.toFixed(1) || '0.0'} unit="N" />
      </div>

      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
      }}>
        <DataItem label="船速" value={speedKmh.toFixed(2)} unit="km/h" large />
        <DataItem
          label="水流阻力"
          value={waterResistance.toFixed(1)}
          unit="N"
          color={resistanceColor}
        />
        <DataItem label="力量平衡" value={(paddleData?.force_balance || 0).toFixed(2)} />
      </div>

      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
      }}>
        <div style={{ fontSize: '12px', opacity: 0.7, marginBottom: '8px' }}>位置信息</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', fontSize: '11px' }}>
          <div>X: {boatState.position.x.toFixed(2)}</div>
          <div>Y: {boatState.position.y.toFixed(2)}</div>
          <div>Z: {boatState.position.z.toFixed(2)}</div>
        </div>
        <div style={{ marginTop: '8px', fontSize: '11px', opacity: 0.7 }}>
          航向: {((boatState.rotation.y * 180 / Math.PI) % 360).toFixed(1)}°
        </div>
      </div>

      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
      }}>
        <div style={{ fontSize: '12px', opacity: 0.7, marginBottom: '8px' }}>水花颜色强度</div>
        <div style={{
          width: '100%',
          height: '12px',
          backgroundColor: '#333',
          borderRadius: '6px',
          overflow: 'hidden',
        }}>
          <div style={{
            width: `${greenIntensity * 100}%`,
            height: '100%',
            background: 'linear-gradient(90deg, #3b82f6, #22c55e)',
            transition: 'width 0.3s ease',
          }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', opacity: 0.5, marginTop: '4px' }}>
          <span>蓝色（低阻）</span>
          <span>绿色（高阻）</span>
        </div>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}

function DataItem({
  label,
  value,
  unit,
  large,
  color,
}: {
  label: string;
  value: string;
  unit?: string;
  large?: boolean;
  color?: string;
}) {
  return (
    <div style={{ marginBottom: large ? '12px' : '8px' }}>
      <div style={{ fontSize: '11px', opacity: 0.7, marginBottom: '4px' }}>{label}</div>
      <div style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: '4px',
      }}>
        <span style={{
          fontSize: large ? '28px' : '20px',
          fontWeight: 700,
          color: color || 'white',
          fontVariantNumeric: 'tabular-nums',
        }}>
          {value}
        </span>
        {unit && (
          <span style={{ fontSize: '12px', opacity: 0.6 }}>{unit}</span>
        )}
      </div>
    </div>
  );
}
