import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Header, View } from './components/Header';
import { LibraryPage } from './components/LibraryPage';
import { CalendarPage } from './components/CalendarPage';
import { ContentsPage } from './components/ContentsPage';
import { ChatSidebar } from './components/ChatSidebar';
import { PostFeed } from './components/PostFeed';
import { Onboarding } from './components/Onboarding';
import { AccountMenu } from './components/AccountMenu';
import { api, AuthUser, Size, ChatEvent, Platform, PostCard, Session, Settings, TimelineItem, toItems } from './lib/appApi';

export default function App({ user }: { user: AuthUser }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [posts, setPosts] = useState<PostCard[]>([]);
  const [platform, setPlatform] = useState<Platform>('linkedin');
  const [focusPostId, setFocusPostId] = useState<string | null>(null);
  const [view, setView] = useState<View>('chat');
  const liveId = useRef(0);

  const ready = settings?.brandStatus === 'ready' && !!settings.brand;

  // settings, polled while a site is being learned
  const refreshSettings = useCallback(async () => {
    const s = await api.settings();
    setSettings(s);
    return s;
  }, []);
  useEffect(() => {
    refreshSettings().catch(() => {});
  }, [refreshSettings]);
  useEffect(() => {
    if (settings?.brandStatus !== 'learning') return;
    const t = setInterval(() => refreshSettings().catch(() => {}), 2500);
    return () => clearInterval(t);
  }, [settings?.brandStatus, refreshSettings]);

  // A chat still working on the server (the page was reloaded or reopened mid-turn), or waiting on
  // videos that are queued or being made, is followed from its stored timeline until it has nothing
  // left in flight. Only a turn locks the composer; a video in the making does not.
  const [resuming, setResuming] = useState<string | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const openSession = useCallback(async (id: string) => {
    setActiveSessionId(id);
    const { timeline, busy: running, videos } = await api.session(id);
    setItems(toItems(timeline, running));
    setServerBusy(running);
    setResuming(running || videos ? id : null);
  }, []);
  useEffect(() => {
    if (!resuming) return;
    let videosBefore = -1;
    const t = setInterval(async () => {
      // a turn streaming in this page owns the timeline until it ends
      if (busyRef.current) return;
      try {
        const { timeline, busy: running, videos = 0 } = await api.session(resuming);
        setItems(toItems(timeline, running));
        setServerBusy(running);
        if (videosBefore !== -1 && videos < videosBefore) api.posts().then((r) => setPosts(r.posts)).catch(() => {});
        videosBefore = videos;
        if (!running && !videos) {
          setResuming(null);
          api.posts().then((r) => setPosts(r.posts)).catch(() => {});
          api.sessions().then((r) => setSessions(r.sessions)).catch(() => {});
        }
      } catch {
        setResuming(null);
      }
    }, 1500);
    return () => clearInterval(t);
  }, [resuming]);

  // once the brand is known: its posts, and the chats (most recent one opened)
  useEffect(() => {
    if (!ready) return;
    api.posts().then((r) => setPosts(r.posts)).catch(() => {});
    api
      .sessions()
      .then(async (r) => {
        setSessions(r.sessions);
        if (r.sessions[0]) await openSession(r.sessions[0].id);
        else {
          setActiveSessionId(null);
          setItems([]);
        }
      })
      .catch(() => {});
  }, [ready, settings?.brand?.id, openSession]);

  const saveWebsite = async (url: string) => {
    await api.setWebsite(url);
    setPosts([]);
    await refreshSettings();
  };

  // Another brand opened: its chats, posts and plans replace the last one's everywhere.
  const leaveBrand = () => {
    setSessions([]);
    setActiveSessionId(null);
    setItems([]);
    setPosts([]);
    setResuming(null);
    setFocusPostId(null);
  };
  const switchBrand = async (slot: number) => {
    await api.switchBrand(slot);
    leaveBrand();
    await refreshSettings();
  };
  // a new brand (Max) opens on the onboarding screen, which asks for its website
  const addBrand = async () => {
    await api.addBrand();
    leaveBrand();
    await refreshSettings();
  };

  const newSession = async () => {
    const { session } = await api.newSession();
    setSessions((prev) => [session, ...prev]);
    setActiveSessionId(session.id);
    setItems([]);
  };

  const deleteSession = async (id: string) => {
    await api.deleteSession(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (id === activeSessionId) {
      setActiveSessionId(null);
      setItems([]);
    }
  };

  const clearFocus = useCallback(() => setFocusPostId(null), []);
  const showPost = (post: PostCard) => {
    const on = (Object.keys(post.images) as Platform[]).filter((p) => post.images[p]?.length);
    if (on.length && !on.includes(platform)) setPlatform(on[0]);
    setFocusPostId(post.id);
  };

  // Progress that arrived before its call did (the pipeline starts as the call
  // is made, and can report before the call's own event is read).
  const early = useRef(new Map<string, Extract<ChatEvent, { type: 'progress' }>['progress']>());
  // One chat event folded into the timeline.
  const fold = (next: TimelineItem[], e: ChatEvent) => {
    const last = next[next.length - 1];
    const push = (item: TimelineItem) => next.push(item);
    const id = () => `live-${++liveId.current}`;
    if (e.type === 'text') {
      if (last?.kind === 'assistant' && last.id.startsWith('live-')) next[next.length - 1] = { ...last, text: last.text + e.text };
      else push({ id: id(), kind: 'assistant', text: e.text });
    } else if (e.type === 'reasoning') {
      if (last?.kind === 'reasoning') next[next.length - 1] = { ...last, text: last.text + e.text };
      else push({ id: id(), kind: 'reasoning', text: e.text });
    } else if (e.type === 'tool') {
      push({ id: id(), kind: 'tool', callId: e.id, name: e.name, label: e.label, input: e.input, state: 'running', startedAt: e.at, progress: early.current.get(e.id) });
      early.current.delete(e.id);
    } else if (e.type === 'tool-result') {
      // found by id: a call can return after later work has begun
      const k = next.findIndex((it) => it.kind === 'tool' && it.callId === e.id);
      if (k !== -1) next[k] = { ...(next[k] as Extract<TimelineItem, { kind: 'tool' }>), output: e.output, state: e.state, endedAt: e.at };
    } else if (e.type === 'progress') {
      const k = next.findIndex((it) => it.kind === 'tool' && it.callId === e.id);
      if (k !== -1) next[k] = { ...(next[k] as Extract<TimelineItem, { kind: 'tool' }>), progress: e.progress };
      else early.current.set(e.id, e.progress);
    } else if (e.type === 'screens') push({ id: id(), kind: 'screens', note: e.note });
    else if (e.type === 'post') push({ id: id(), kind: 'post', post: e.post });
    else if (e.type === 'error') push({ id: id(), kind: 'error', text: e.text });
    else if (e.type === 'done')
      next.forEach((it, k) => {
        if (it.kind === 'tool' && it.state === 'running') next[k] = { ...it, state: 'done' };
      });
  };

  // Events land in a queue and are painted once a frame, however many arrived.
  const queue = useRef<ChatEvent[]>([]);
  const queued = useRef(false);
  const handleEvent = (e: ChatEvent) => {
    queue.current.push(e);
    if (e.type === 'post') {
      setPosts((prev) => [e.post, ...prev.filter((p) => p.id !== e.post.id)]);
      showPost(e.post);
    }
    if (queued.current) return;
    queued.current = true;
    requestAnimationFrame(() => {
      queued.current = false;
      const events = queue.current.splice(0);
      setItems((prev) => {
        const next = [...prev];
        events.forEach((ev) => fold(next, ev));
        return next;
      });
    });
  };

  const send = async (text: string, chosen: Platform | '', size: Size) => {
    let id = activeSessionId;
    if (!id) {
      const { session } = await api.newSession();
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      id = session.id;
    }
    setItems((prev) => [...prev, { id: `live-${++liveId.current}`, kind: 'user', text, platform: chosen, size }]);
    setBusy(true);
    try {
      await api.send(id, text, chosen, size, handleEvent);
    } catch (err) {
      handleEvent({ type: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
      api.sessions().then((r) => setSessions(r.sessions)).catch(() => {});
      // a video the turn queued arrives later: follow the chat until it does
      api
        .session(id)
        .then((r) => {
          if (r.videos) setResuming(id);
        })
        .catch(() => {});
    }
  };

  if (!settings)
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#FBF9F5]">
        <Loader2 className="w-5 h-5 animate-spin text-[#78716C]" />
      </div>
    );

  if (!ready) {
    // an added brand can go back to one the account already has
    const back = settings.brands.find((b) => b.slot !== settings.activeSlot && b.included && b.status === 'ready');
    return (
      <>
        {/* the account menu (who is signed in, Log out) stays reachable before a brand exists */}
        <div className="fixed top-3 right-4 z-50">
          <AccountMenu user={user} onPlanChanged={() => refreshSettings().catch(() => {})} />
        </div>
        <Onboarding settings={settings} onSubmit={saveWebsite} back={back ? { name: back.name, go: () => switchBrand(back.slot).catch(() => {}) } : undefined} />
      </>
    );
  }
  const brandKey = settings.brand!.id;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FBF9F5] text-slate-900">
      <Header
        user={user}
        settings={settings}
        onSaveWebsite={saveWebsite}
        onBrandSaved={() => refreshSettings().catch(() => {})}
        onSwitchBrand={switchBrand}
        onAddBrand={addBrand}
        view={view}
        onChangeView={setView}
      />
      {view === 'posts' && (
        <main className="flex-1 min-h-0 overflow-hidden bg-[#FAF8F3]">
          <LibraryPage key={brandKey} />
        </main>
      )}
      {view === 'contents' && (
        <main className="flex-1 min-h-0 overflow-hidden bg-[#FAF8F3]">
          <ContentsPage
            key={brandKey}
            onGenerate={(text, p) => {
              // a planned post goes to the main agent like a typed message, with its platform chosen
              setView('chat');
              send(text, p, '').catch(() => {});
            }}
            onOpenPost={(id) => {
              // the post a planned entry became, opened beside the chat
              const open = (list: PostCard[]) => {
                const post = list.find((x) => x.id === id);
                if (!post) return false;
                setView('chat');
                showPost(post);
                return true;
              };
              if (!open(posts))
                api
                  .posts()
                  .then((r) => {
                    setPosts(r.posts);
                    open(r.posts);
                  })
                  .catch(() => {});
            }}
          />
        </main>
      )}
      {view === 'calendar' && (
        <main className="flex-1 min-h-0 overflow-hidden bg-[#FAF8F3]">
          <CalendarPage key={brandKey} />
        </main>
      )}
      <main className={`flex-1 min-h-0 w-full flex-row overflow-hidden ${view === 'chat' ? 'flex' : 'hidden'}`}>
        <section className="w-[30%] min-w-[320px] h-full border-r border-[#EAE6DD] flex flex-col overflow-hidden">
          <ChatSidebar
            sessions={sessions}
            activeSessionId={activeSessionId}
            items={items}
            busy={busy || (serverBusy && resuming === activeSessionId)}
            brandName={settings.brand!.name}
            onNewSession={newSession}
            onSelectSession={(id) => openSession(id).catch(() => {})}
            onDeleteSession={(id) => deleteSession(id).catch(() => {})}
            onSend={(text, p, size) => send(text, p, size)}
            onOpenPost={showPost}
          />
        </section>
        <section className="flex-1 h-full overflow-hidden bg-[#FAF8F3]">
          <PostFeed posts={posts} brand={settings.brand!} platform={platform} onSelectPlatform={setPlatform} focusPostId={focusPostId} onFocused={clearFocus} />
        </section>
      </main>
    </div>
  );
}
