import React, { memo, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, Loader2, TriangleAlert } from 'lucide-react';
import { PLATFORMS, Platform, PostCard, Progress, TimelineItem } from '../lib/appApi';

/**
 * One turn of the agent, ported from Redline's Ask.
 *
 * A turn is blocks: consecutive thinking and tool calls fold into ONE work line
 * — the call running right now while it streams (shimmering), "Worked for 9s"
 * once it is done — that opens into a timeline with each call's input and
 * result. The prose sits outside it, growing as it is written.
 */

type Step = Extract<TimelineItem, { kind: 'tool' }> | Extract<TimelineItem, { kind: 'reasoning' }>;

type Block =
  | { type: 'text'; text: string }
  | { type: 'work'; steps: Step[] }
  | { type: 'post'; post: PostCard }
  | { type: 'screens'; note: string }
  | { type: 'error'; text: string };

function toBlocks(items: TimelineItem[]): Block[] {
  const blocks: Block[] = [];
  for (const item of items) {
    const last = blocks[blocks.length - 1];
    if (item.kind === 'tool' || item.kind === 'reasoning') {
      if (last?.type === 'work') last.steps.push(item);
      else blocks.push({ type: 'work', steps: [item] });
    } else if (item.kind === 'assistant') {
      if (last?.type === 'text') last.text += item.text;
      else blocks.push({ type: 'text', text: item.text });
    } else if (item.kind === 'post') blocks.push({ type: 'post', post: item.post });
    else if (item.kind === 'screens') blocks.push({ type: 'screens', note: item.note });
    else if (item.kind === 'error') blocks.push({ type: 'error', text: item.text });
  }
  return blocks;
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ children, className }) {
            const text = String(children ?? '');
            const block = text.includes('\n') || /language-/.test(className ?? '');
            if (!block) return <code className="md-code">{text.replace(/\n$/, '')}</code>;
            return (
              <pre className="code-block">
                <code>{text.replace(/\n$/, '')}</code>
              </pre>
            );
          },
          pre: ({ children }) => <>{children}</>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="md-table-wrap">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

const pretty = (value: unknown): string => {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const duration = (seconds: number): string =>
  seconds < 60 ? `${Math.max(1, Math.round(seconds))}s` : `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;

function AgentMessageImpl({
  items,
  streaming,
  renderPost,
  renderScreens,
}: {
  items: TimelineItem[];
  streaming: boolean;
  renderPost: (post: PostCard) => React.ReactNode;
  renderScreens?: (note: string) => React.ReactNode;
}) {
  const blocks = toBlocks(items);
  const last = blocks.length - 1;

  return (
    <div className="turn-body">
      {blocks.map((block, i) => {
        if (block.type === 'text') return block.text.trim() ? <Markdown key={i}>{block.text}</Markdown> : null;
        if (block.type === 'post')
          return (
            <div key={i} className="my-2">
              {renderPost(block.post)}
            </div>
          );
        if (block.type === 'screens')
          return (
            <div key={i} className="my-2">
              {renderScreens?.(block.note)}
            </div>
          );
        if (block.type === 'error')
          return (
            <p key={i} className="turn-error">
              <TriangleAlert size={13} strokeWidth={2} className="shrink-0 mt-0.5" />
              {block.text}
            </p>
          );
        // a post being made is shown outside the folded work, slide by slide
        const making = block.steps.filter((s): s is Extract<Step, { kind: 'tool' }> => s.kind === 'tool' && s.state === 'running' && !!s.progress);
        return (
          <React.Fragment key={i}>
            <WorkGroup steps={block.steps} streaming={streaming && i === last} />
            {streaming && making.map((s) => <PostInProgress key={s.id} progress={s.progress!} />)}
          </React.Fragment>
        );
      })}

      {/* Nothing yet: three dots, so the chat is never blank after a send. */}
      {streaming && blocks.length === 0 && (
        <span className="typing">
          <i />
          <i />
          <i />
        </span>
      )}

      {/* A caret only while prose is what is arriving. */}
      {streaming && blocks[last]?.type === 'text' && <span className="stream-caret" />}
    </div>
  );
}

export const AgentMessage = memo(AgentMessageImpl);

function WorkGroup({ steps, streaming }: { steps: Step[]; streaming: boolean }) {
  const [open, setOpen] = useState(false);
  const mounted = useRef(Date.now());
  const [took, setTook] = useState<number | null>(null);

  useEffect(() => {
    if (!streaming && took === null) setTook(Math.max(1, (Date.now() - mounted.current) / 1000));
  }, [streaming, took]);

  const tools = steps.filter((s): s is Extract<Step, { kind: 'tool' }> => s.kind === 'tool');
  const lastTool = tools[tools.length - 1];
  const startedAt = tools.find((t) => t.startedAt)?.startedAt;
  const endedAt = Math.max(0, ...tools.map((t) => t.endedAt || 0)) || undefined;
  const measured = startedAt !== undefined && endedAt !== undefined && endedAt >= startedAt ? (endedAt - startedAt) / 1000 : null;
  const done = measured !== null ? `Worked for ${duration(measured)}` : took !== null && took > 1 ? `Worked for ${duration(took)}` : 'Worked';
  const label = streaming ? (lastTool ? `${lastTool.label}${progressNote(lastTool.progress)}` : 'Thinking') : done;

  return (
    <div className="work-group">
      <button type="button" className="work-head" onClick={() => setOpen((v) => !v)}>
        <span className={`work-label${streaming ? ' shimmer' : ''}`}>{label}</span>
        <span className={`work-chev${open ? ' open' : ''}`}>
          <ChevronDown size={13} />
        </span>
      </button>

      {open && (
        <div className="work-steps">
          {steps.map((step) =>
            step.kind === 'reasoning' ? (
              <div key={step.id} className="work-step is-reason">
                <span className="work-dot" />
                <div className="work-reason">{step.text}</div>
              </div>
            ) : (
              <WorkTool key={step.id} step={step} />
            )
          )}
        </div>
      )}
    </div>
  );
}

function WorkTool({ step }: { step: Extract<Step, { kind: 'tool' }> }) {
  const [open, setOpen] = useState(false);
  const detail = step.input !== undefined || step.output !== undefined;

  return (
    <div className={`work-step is-tool ${step.state}`}>
      <span className="work-dot" />
      <button type="button" className={`work-tool${detail ? '' : ' plain'}`} onClick={() => detail && setOpen((v) => !v)}>
        <span className="work-tool-name">{step.label}</span>
        {detail && (
          <span className={`work-tool-chev${open ? ' open' : ''}`}>
            <ChevronDown size={11} />
          </span>
        )}
      </button>

      {open && detail && (
        <div className="work-tool-detail">
          {step.input !== undefined && (
            <div>
              <div className="work-detail-label">Input</div>
              <pre>{pretty(step.input)}</pre>
            </div>
          )}
          {step.output !== undefined && (
            <div>
              <div className="work-detail-label">Result</div>
              <pre>{pretty(step.output)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const RATIO: Record<Platform, string> = { linkedin: '4 / 5', instagram: '4 / 5', twitter: '16 / 9', facebook: '1 / 1', video: '16 / 9' };
const platformLabel = (p: string) => PLATFORMS.find((x) => x.id === p)?.label || p;

function progressNote(p?: Progress): string {
  if (!p) return '';
  if (p.stage === 'video') return p.percent != null ? ` · rendering ${p.percent}%` : p.videoLabel ? ` · ${p.videoLabel.charAt(0).toLowerCase()}${p.videoLabel.slice(1)}` : '';
  if (p.stage === 'writing') return ' · writing the story';
  const total = p.headlines.length * p.platforms.length;
  const drawn = Object.values(p.images).reduce((n, list) => n + (list?.length || 0), 0);
  return ` · slide ${Math.min(drawn + 1, total)} of ${total}`;
}

/**
 * A post while it is being made. The story's headlines stand in as tiles the
 * moment it is written, and each tile turns into its slide as that slide is
 * drawn — so a two-minute render is something you watch, not a spinner.
 */
function PostInProgress({ progress }: { progress: Progress }) {
  if (progress.stage === 'video') return <VideoInProgress progress={progress} />;
  const writing = progress.stage === 'writing';
  const tiles = writing ? ['', '', ''] : progress.headlines;
  return (
    <div className="my-2 rounded-2xl border border-[#E7E2D8] bg-white overflow-hidden shadow-2xs">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#F2EEE5] text-[11.5px] text-[#57534E]">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A830]" />
        <span className="font-medium text-[#1C1917]">{writing ? 'Writing the story' : 'Drawing the slides'}</span>
        {!writing && <span className="text-[#A8A29E]">{progressNote(progress).replace(/^ · /, '')}</span>}
      </div>
      <div className="p-2.5 space-y-2.5">
        {progress.platforms.map((platform) => {
          const images = progress.images[platform as Platform] || [];
          return (
            <div key={platform}>
              {progress.platforms.length > 1 && <div className="text-[10.5px] font-semibold text-[#78716C] mb-1">{platformLabel(platform)}</div>}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {tiles.map((headline, k) => (
                  <div
                    key={k}
                    className="relative shrink-0 w-[112px] rounded-lg overflow-hidden border border-[#EFECE3] bg-[#F7F4EE]"
                    style={{ aspectRatio: progress.ratio ? progress.ratio.replace(':', ' / ') : RATIO[platform as Platform] || '4 / 5' }}
                  >
                    {images[k] ? (
                      <a href={images[k]} target="_blank" rel="noreferrer">
                        <img src={images[k]} alt="" className="w-full h-full object-cover slide-in" />
                      </a>
                    ) : (
                      <div className="tile-wait absolute inset-0 p-2 flex flex-col justify-between">
                        <span className="text-[9.5px] font-semibold text-[#A8A29E]">{writing ? '' : `${k + 1}`}</span>
                        {headline && <span className="text-[9.5px] leading-snug text-[#78716C] line-clamp-4">{headline}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A video while the video agent makes it: what it is doing now (reading the
 * method, capturing pages, writing the storyboard, looking at its own frames),
 * then the render filling up.
 */
function VideoInProgress({ progress }: { progress: Progress }) {
  const rendering = progress.percent != null;
  return (
    <div className="my-2 rounded-2xl border border-[#E7E2D8] bg-white overflow-hidden shadow-2xs">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#F2EEE5] text-[11.5px] text-[#57534E]">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A830]" />
        <span className="font-medium text-[#1C1917]">{rendering ? 'Rendering the video' : 'Making the video'}</span>
        {rendering && <span className="text-[#A8A29E]">{progress.percent}%</span>}
      </div>
      <div className="p-2.5">
        <div className="relative aspect-video rounded-lg overflow-hidden border border-[#EFECE3] bg-[#F7F4EE]">
          <div className="tile-wait absolute inset-0" />
          <div className="absolute inset-0 flex items-end p-3">
            <span className="text-[11.5px] text-[#57534E] bg-white/85 rounded-md px-2 py-1 truncate max-w-full">{progress.videoLabel || 'Starting'}</span>
          </div>
        </div>
        {rendering && (
          <div className="mt-2 h-1.5 rounded-full bg-[#F2EEE5] overflow-hidden">
            <div className="h-full bg-[#1C1917] transition-all duration-500" style={{ width: `${progress.percent}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}
