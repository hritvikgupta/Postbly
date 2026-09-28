import React from 'react';
import { ThinkingOrb, type OrbState } from 'thinking-orbs';

// The app's mark and the agent's face in the chat: a thinking orb
// (thinking-orbs, libraries.dev/orbs). It shows what the agent is doing —
// searching, writing, making a post — and breathes slowly when idle.
export type Activity = 'idle' | 'working' | 'searching' | 'composing' | 'making';

const STATE: Record<Activity, OrbState> = {
  idle: 'breathing',
  working: 'working',
  searching: 'searching',
  composing: 'composing',
  making: 'shaping',
};

export function AgentOrb({ size, activity = 'idle', still = false }: { size: 20 | 32 | 64; activity?: Activity; still?: boolean }) {
  return <ThinkingOrb state={STATE[activity]} size={size} theme="light" paused={still} />;
}
