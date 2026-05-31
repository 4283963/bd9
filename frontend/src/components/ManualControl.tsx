import { useState, useEffect } from 'react';
import { useSimulationStore } from '../store/useSimulationStore';

interface ManualControlProps {
  onTriggerAccident?: () => void;
  onResolveAccident?: () => void;
}

export function ManualControl({ onTriggerAccident, onResolveAccident }: ManualControlProps) {
  const [isManualMode, setIsManualMode] = useState(false);
  const [leftForce, setLeftForce] = useState(30);
  const [rightForce, setRightForce] = useState(30);
  const [frequency, setFrequency] = useState(2);
  const [isSending, setIsSending] = useState(false);
  const accident = useSimulationStore((state) => state.accident);
  const updateBoatState = useSimulationStore((state) => state.updateBoatState);

  useEffect(() => {
    if (!isManualMode || !isSending) return;

    const interval = setInterval(() => {
      const avgForce = (leftForce + rightForce) / 2;
      const forceDiff = rightForce - leftForce;
      const velocity = avgForce * 0.15;
      const angularVelocity = forceDiff * 0.08;
      const waterResistance = 0.5 * 1000 * velocity * velocity * 0.05 +
                             0.5 * 1000 * Math.abs(angularVelocity) * Math.abs(angularVelocity) * 0.02;

      useSimulationStore.getState().setPaddleData({
        left_force: leftForce,
        right_force: rightForce,
        frequency,
        average_force: avgForce,
        force_balance: 1 - (Math.abs(forceDiff) / Math.max(leftForce, rightForce, 1)),
        velocity,
        angular_velocity: angularVelocity,
        water_resistance: waterResistance,
        timestamp: Date.now(),
        athlete_id: 'manual',
      });
    }, 500);

    return () => clearInterval(interval);
  }, [isManualMode, isSending, leftForce, rightForce, frequency]);

  const handleReset = () => {
    useSimulationStore.getState().reset();
    updateBoatState({
      position: { x: 0, y: 0.3, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: 0,
    });
  };

  return (
    <div style={{
      position: 'absolute',
      top: 20,
      right: 20,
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
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>手动控制</h3>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          cursor: 'pointer',
          fontSize: '12px',
        }}>
          <input
            type="checkbox"
            checked={isManualMode}
            onChange={(e) => setIsManualMode(e.target.checked)}
            style={{ width: '16px', height: '16px', cursor: 'pointer' }}
          />
          启用
        </label>
      </div>

      {isManualMode && (
        <>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', opacity: 0.7, marginBottom: '6px' }}>
              左桨力度: {leftForce} N
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={leftForce}
              onChange={(e) => setLeftForce(Number(e.target.value))}
              style={{ width: '100%', height: '8px', borderRadius: '4px', cursor: 'pointer' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', opacity: 0.7, marginBottom: '6px' }}>
              右桨力度: {rightForce} N
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={rightForce}
              onChange={(e) => setRightForce(Number(e.target.value))}
              style={{ width: '100%', height: '8px', borderRadius: '4px', cursor: 'pointer' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', opacity: 0.7, marginBottom: '6px' }}>
              桨频: {frequency.toFixed(1)} Hz
            </label>
            <input
              type="range"
              min="0.5"
              max="5"
              step="0.1"
              value={frequency}
              onChange={(e) => setFrequency(Number(e.target.value))}
              style={{ width: '100%', height: '8px', borderRadius: '4px', cursor: 'pointer' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => setIsSending(!isSending)}
              style={{
                flex: 1,
                padding: '10px 16px',
                border: 'none',
                borderRadius: '8px',
                backgroundColor: isSending ? '#ef4444' : '#22c55e',
                color: 'white',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              {isSending ? '停止发送' : '模拟划桨'}
            </button>
            <button
              onClick={handleReset}
              style={{
                flex: 1,
                padding: '10px 16px',
                border: 'none',
                borderRadius: '8px',
                backgroundColor: '#3b82f6',
                color: 'white',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              重置位置
            </button>
          </div>

          <div style={{
            marginTop: '12px',
            padding: '8px 12px',
            backgroundColor: 'rgba(59, 130, 246, 0.2)',
            borderRadius: '6px',
            fontSize: '11px',
            lineHeight: 1.5,
            opacity: 0.8,
          }}>
            💡 提示：左右桨力度差异会产生转向效果，力度越大速度越快，水花会根据阻力大小变绿。
          </div>
        </>
      )}

      {!isManualMode && (
        <div style={{
          padding: '12px',
          backgroundColor: 'rgba(255, 255, 255, 0.05)',
          borderRadius: '8px',
          fontSize: '12px',
          lineHeight: 1.6,
          opacity: 0.7,
        }}>
          启用手动控制后，可以模拟运动员划桨数据。<br />
          也可以通过 HTTP API 发送真实数据：<br />
          <code style={{ fontSize: '10px', color: '#22c55e' }}>POST /api/paddle</code>
        </div>
      )}

      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
      }}>
        <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, color: '#ef4444' }}>
          🚨 事故测试
        </h4>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={onTriggerAccident}
            disabled={accident.isActive}
            style={{
              flex: 1,
              padding: '10px 12px',
              border: 'none',
              borderRadius: '8px',
              backgroundColor: accident.isActive ? '#6b7280' : '#dc2626',
              color: 'white',
              fontWeight: 600,
              cursor: accident.isActive ? 'not-allowed' : 'pointer',
              fontSize: '13px',
              transition: 'all 0.2s',
              opacity: accident.isActive ? 0.5 : 1,
            }}
          >
            触发卡线事故
          </button>
          <button
            onClick={onResolveAccident}
            disabled={!accident.isActive}
            style={{
              flex: 1,
              padding: '10px 12px',
              border: 'none',
              borderRadius: '8px',
              backgroundColor: !accident.isActive ? '#6b7280' : '#16a34a',
              color: 'white',
              fontWeight: 600,
              cursor: !accident.isActive ? 'not-allowed' : 'pointer',
              fontSize: '13px',
              transition: 'all 0.2s',
              opacity: !accident.isActive ? 0.5 : 1,
            }}
          >
            解除报警
          </button>
        </div>
        <div style={{
          marginTop: '10px',
          padding: '8px 12px',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderRadius: '6px',
          fontSize: '11px',
          lineHeight: 1.5,
          opacity: 0.8,
          color: '#fca5a5',
        }}>
          ⚠️ 自动检测条件：连续10秒桨频为0，但拉力传感器数值持续异常偏高（>80N）
        </div>
      </div>
    </div>
  );
}
