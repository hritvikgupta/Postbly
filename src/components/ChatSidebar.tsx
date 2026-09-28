import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  ChevronDown,
  FileSearch,
  History,
  Layers,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  User,
  Wand2,
} from 'lucide-react';
import { PLATFORMS, Platform, PostCard, Session, SIZES, Size, TimelineItem, thumbOf } from '../lib/appApi';
import { AgentMessage } from './AgentMessage';
import { ProductScreens } from './ProductScreens';
import { AgentOrb, type Activity } from './AgentOrb';

// What the agent is doing right now, from the last thing in its turn.
function activityOf(items: TimelineItem[]): Activity {
  const last = items[items.length - 1];
  if (!last) return 'working';
  if (last.kind === 'assistant') return 'composing';
  if (last.kind === 'tool' && last.state === 'running') {
    if (last.name === 'generate_post') return 'making';
    if (last.name === 'search_site') return 'searching';
  }
  return 'working';
}

interface ChatSidebarProps {
  sessions: Session[];
  activeSessionId: string | null;
  items: TimelineItem[];
  busy: boolean;
  brandName: string;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onSend: (text: string, platform: Platform | '', size: Size) => void;
  onOpenPost: (post: PostCard) => void;
}

const TOOL_ICON: Record<string, React.ElementType> = {
  brand_overview: BookOpen,
  list_angles: Layers,
  past_posts: History,
  search_site: Search,
  generate_post: Wand2,
};

// **bold**, "- " bullets and line breaks — all the agent's replies use.
function Rich({ text }: { text: string }) {
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={i} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    );
  const lines = text.trim().split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, i) =>
        /^\s*[-*•]\s+/.test(line) ? (
          <div key={i} className="flex gap-1.5 pl-0.5">
            <span className="text-[#A8A29E]">•</span>
            <span>{inline(line.replace(/^\s*[-*•]\s+/, ''))}</span>
          </div>
        ) : line.trim() ? (
          <p key={i}>{inline(line)}</p>
        ) : (
          <div key={i} className="h-1" />
        )
      )}
    </div>
  );
}

function PostChip({ post, onOpen }: { post: PostCard; onOpen: () => void }) {
  const platforms = Object.keys(post.images) as Platform[];
  const first = thumbOf(post, platforms[0]);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-white border border-[#EAE6DE] hover:border-[#D0C7B6] shadow-2xs text-left transition-colors cursor-pointer"
    >
      {first && <img src={first} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[#EFECE3]" />}
      <div className="min-w-0 flex-1">
        <div className="text-[11.5px] font-semibold text-[#1C1917] truncate">{post.headlines[0]}</div>
        <div className="text-[10.5px] text-[#78716C] truncate">
          {post.format === 'carousel' ? `${post.slides}-slide carousel` : post.format === 'video' ? '16:9 video' : `${post.format} post`} ·{' '}
          {platforms.map((p) => PLATFORMS.find((x) => x.id === p)?.label || p).join(', ')}
        </div>
      </div>
      <span className="text-[10.5px] font-semibold text-[#1C1917] px-2 py-1 rounded-lg bg-[#F5F2EB] shrink-0">View</span>
    </button>
  );
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  sessions,
  activeSessionId,
  items,
  busy,
  brandName,
  onNewSession,
  onSelectSession,
  onDeleteSession,
  onSend,
  onOpenPost,
}) => {
  const [input, setInput] = useState('');
  const [platform, setPlatform] = useState<Platform | ''>('linkedin');
  const [size, setSize] = useState<Size>('');
  const [showSessions, setShowSessions] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  // Follow the tail while it streams; stop the moment the reader scrolls up.
  const follow = useRef(true);
  useEffect(() => {
    const el = threadRef.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  });

  // The timeline as turns: each user message, then everything the agent did
  // until the next one.
  const turns: Array<{ role: 'user'; item: Extract<TimelineItem, { kind: 'user' }> } | { role: 'agent'; key: string; items: TimelineItem[] }> = [];
  for (const item of items) {
    const last = turns[turns.length - 1];
    if (item.kind === 'user') turns.push({ role: 'user', item });
    else if (last?.role === 'agent') last.items.push(item);
    else turns.push({ role: 'agent', key: item.id, items: [item] });
  }
  // after a send, the agent's turn is open before anything has arrived
  if (busy && turns[turns.length - 1]?.role !== 'agent') turns.push({ role: 'agent', key: 'pending', items: [] });

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || busy) return;
    follow.current = true;
    onSend(input.trim(), platform, platform === 'video' ? '' : size);
    setInput('');
  };

  const suggestions = [
    `What should ${brandName} post this week?`,
    'Make a carousel on how the product works',
    'Make 3 posts, each a different angle',
    'What have we posted so far?',
  ];

  return (
    <aside className="w-full h-full flex flex-col bg-[#FBF9F5] overflow-hidden">
      {/* Sessions */}
      <div className="shrink-0 px-3.5 pt-3 pb-2 border-b border-[#EAE6DD]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowSessions((v) => !v)}
            className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#78716C] hover:text-[#1C1917] cursor-pointer"
          >
            <ChevronDown className={`w-3 h-3 transition-transform ${showSessions ? '' : '-rotate-90'}`} />
            Chats
          </button>
          <button
            type="button"
            onClick={onNewSession}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#1C1917] bg-white border border-[#E7E2D8] hover:border-[#1C1917] transition-colors cursor-pointer"
            title="New chat"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>
        {showSessions && (
          <div className="mt-2 max-h-[168px] overflow-y-auto space-y-0.5 pr-0.5">
            {sessions.length === 0 && <div className="text-[11px] text-[#A8A29E] px-2 py-1.5">No chats yet.</div>}
            {sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => onSelectSession(s.id)}
                className={`group flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-[12px] ${
                  s.id === activeSessionId ? 'bg-white border border-[#E7E2D8] text-[#1C1917] shadow-2xs' : 'text-[#57534E] hover:bg-[#F2EEE5] border border-transparent'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[#A8A29E]" />
                <span className="truncate flex-1">{s.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(s.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[#A8A29E] hover:text-[#DC2626] transition-opacity cursor-pointer"
                  title="Delete chat"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Conversation */}
      <div
        ref={threadRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-4 text-[12.5px] leading-relaxed text-[#292524]"
      >
        {items.length === 0 ? (
          <div className="pt-6 space-y-3">
            <p className="font-editorial text-[19px] leading-snug text-[#1C1917] tracking-tight">
              Tell me what to post for {brandName}, or ask what to post next. I read your site and everything we have posted before.
            </p>
            <div className="flex flex-col gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setInput(s)}
                  className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-white border border-[#EAE5DA] text-[#57534E] hover:text-[#1C1917] hover:border-[#D0C7B6] transition-colors shadow-2xs cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn, i) =>
            turn.role === 'user' ? (
              <div key={turn.item.id} className="flex justify-end">
                <div className="max-w-[86%] px-3 py-2 rounded-2xl rounded-tr-sm bg-[#1C1917] text-white text-[13px]">
                  <div className="whitespace-pre-line">{turn.item.text}</div>
                  {(turn.item.platform || turn.item.size) && (
                    <div className="mt-1 text-[10px] text-stone-400">
                      {[PLATFORMS.find((p) => p.id === turn.item.platform)?.label, SIZES.find((x) => x.id && x.id === turn.item.size)?.label]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div key={turn.key} className="flex gap-2.5 items-start">
                {/* the latest turn's orb is live (hopping while it works); older ones hold still */}
                <div className="w-8 h-8 shrink-0 -mt-1">
                  <AgentOrb size={32} activity={busy && i === turns.length - 1 ? activityOf(turn.items) : 'idle'} still={i !== turns.length - 1} />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <AgentMessage
                    items={turn.items}
                    streaming={busy && i === turns.length - 1}
                    renderPost={(post) => <PostChip post={post} onOpen={() => onOpenPost(post)} />}
                    renderScreens={(note) => (
                      <div className="rounded-2xl border border-[#E7E2D8] bg-[#FBF9F5] p-2.5">
                        <ProductScreens
                          note={note}
                          onContinue={busy ? undefined : () => onSend('I have uploaded and approved the product screens. Go ahead with the video.', 'video', '')}
                        />
                      </div>
                    )}
                  />
                </div>
              </div>
            )
          )
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 p-3.5 pt-2">
        <form
          onSubmit={submit}
          className="bg-white rounded-2xl border border-[#E7E2D8] shadow-sm focus-within:border-[#1C1917] focus-within:ring-1 focus-within:ring-[#1C1917] transition-all p-3 pb-2 flex flex-col"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) submit(e);
            }}
            placeholder={busy ? 'Working on it…' : 'Ask for posts, or ask what to post next…'}
            rows={3}
            className="w-full resize-none text-sm text-[#1C1917] placeholder-[#A8A29E] bg-transparent focus:outline-none leading-relaxed"
          />
          <div className="flex items-center justify-between pt-2 mt-1 border-t border-[#F5F2EB]">
            <label className="relative flex items-center">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as Platform | '')}
                className="appearance-none pl-2.5 pr-7 py-1 rounded-lg bg-[#F5F2EB] hover:bg-[#EAE5DA] text-[11.5px] font-medium text-[#1C1917] focus:outline-none cursor-pointer"
                title="Which platform the post is for"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="">Let the agent choose</option>
              </select>
              <ChevronDown className="w-3 h-3 absolute right-2 pointer-events-none text-[#78716C]" />
            </label>
            <label className={`relative flex items-center ml-1.5 mr-auto ${platform === 'video' ? 'invisible' : ''}`}>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value as Size)}
                className="appearance-none pl-2.5 pr-7 py-1 rounded-lg bg-[#F5F2EB] hover:bg-[#EAE5DA] text-[11.5px] font-medium text-[#1C1917] focus:outline-none cursor-pointer"
                title="The size of the post"
              >
                {SIZES.map((x) => (
                  <option key={x.id || 'platform'} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 absolute right-2 pointer-events-none text-[#78716C]" />
            </label>
            <button
              type="submit"
              disabled={!input.trim() || busy}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                input.trim() && !busy ? 'bg-[#1C1917] text-white hover:bg-[#38332F] cursor-pointer' : 'bg-[#D6D0C4] text-white cursor-default'
              }`}
              title="Send"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-4 h-4 stroke-[2.5]" />}
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
};
