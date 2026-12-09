import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { MessageSquare, Plus, Send, LogOut, ArrowLeft, Paperclip, Mic, Square, X, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useUserRole } from '@/hooks/useUserRole';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { compressImage } from '@/utils/imageCompression';
import { audioInfo } from '@/utils/mediaUpload';

interface Profile { id: string; name: string; email: string; }
interface Conversation { id: string; user_a: string; user_b: string; last_message_at: string; other?: Profile; unread?: number; }
interface Message {
  id: string; conversation_id: string; sender_id: string; recipient_id: string;
  body: string | null; created_at: string; read_at: string | null;
  attachment_path?: string | null; attachment_type?: string | null;
  attachment_name?: string | null; attachment_size?: number | null;
  attachment_duration_ms?: number | null;
}

const BUCKET = 'message-attachments';

const Messages = () => {
  const navigate = useNavigate();
  const { orgId, loading: roleLoading } = useUserRole();
  const [me, setMe] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [policy, setPolicy] = useState<'everyone'|'admins_only'|'to_admins_only'|'disabled'>('everyone');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [input, setInput] = useState('');
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id || null));
  }, []);

  useEffect(() => {
    if (!orgId || !me) return;
    loadAll();
    const channel = supabase.channel(`messages-org-${orgId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' },
        () => { loadAll(); if (activeId) loadMessages(activeId); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orgId, me]);

  useEffect(() => { if (activeId) loadMessages(activeId); }, [activeId]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }); }, [messages]);

  const loadAll = async () => {
    if (!orgId || !me) return;
    const [{ data: org }, { data: profs }, { data: convs }] = await Promise.all([
      supabase.from('organizations').select('messaging_policy').eq('id', orgId).single(),
      supabase.from('profiles').select('id, name, email').eq('org_id', orgId),
      supabase.from('conversations').select('*').or(`user_a.eq.${me},user_b.eq.${me}`).order('last_message_at', { ascending: false }),
    ]);
    if (org) setPolicy((org as any).messaging_policy || 'everyone');
    setProfiles(profs || []);
    const profileMap = new Map((profs || []).map((p) => [p.id, p as Profile]));
    const enriched = await Promise.all((convs || []).map(async (c: any) => {
      const otherId = c.user_a === me ? c.user_b : c.user_a;
      const { count } = await supabase.from('messages').select('*', { count: 'exact', head: true })
        .eq('conversation_id', c.id).eq('recipient_id', me).is('read_at', null);
      return { ...c, other: profileMap.get(otherId), unread: count || 0 };
    }));
    setConversations(enriched);
  };

  const signAttachments = async (msgs: Message[]) => {
    const paths = msgs.map(m => m.attachment_path).filter(Boolean) as string[];
    if (paths.length === 0) return;
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
    if (!data) return;
    setSignedUrls(prev => {
      const next = { ...prev };
      data.forEach((d, i) => { if (d.signedUrl) next[paths[i]] = d.signedUrl; });
      return next;
    });
  };

  const loadMessages = async (convId: string) => {
    const { data } = await supabase.from('messages').select('*').eq('conversation_id', convId).order('created_at');
    const msgs = (data || []) as Message[];
    setMessages(msgs);
    await signAttachments(msgs);
    if (me) {
      await supabase.from('messages').update({ read_at: new Date().toISOString() })
        .eq('conversation_id', convId).eq('recipient_id', me).is('read_at', null);
    }
  };

  const canMessage = (otherId: string): boolean => {
    if (!me || policy === 'disabled' || otherId === me) return false;
    return true;
  };

  const startConversation = async (otherId: string) => {
    if (!me || !orgId) return;
    const [a, b] = me < otherId ? [me, otherId] : [otherId, me];
    const { data: existing } = await supabase.from('conversations').select('*')
      .eq('org_id', orgId).eq('user_a', a).eq('user_b', b).maybeSingle();
    let conv = existing;
    if (!conv) {
      const { data, error } = await supabase.from('conversations')
        .insert({ org_id: orgId, user_a: a, user_b: b }).select().single();
      if (error) { toast.error(error.message); return; }
      conv = data;
    }
    setNewDialogOpen(false);
    await loadAll();
    setActiveId(conv.id);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeId || !me || !orgId) return;
    const conv = conversations.find(c => c.id === activeId);
    if (!conv) return;
    const recipient = conv.user_a === me ? conv.user_b : conv.user_a;
    const body = input.trim();
    setInput('');
    const { error } = await supabase.from('messages').insert({
      conversation_id: activeId, org_id: orgId, sender_id: me, recipient_id: recipient, body,
    });
    if (error) { toast.error(error.message); setInput(body); return; }
    loadMessages(activeId); loadAll();
  };

  const uploadAndSend = async (
    blob: Blob,
    attachment_type: 'image' | 'audio',
    fileName: string,
    extra: { duration_ms?: number } = {}
  ) => {
    if (!activeId || !me || !orgId) return;
    const conv = conversations.find(c => c.id === activeId);
    if (!conv) return;
    const recipient = conv.user_a === me ? conv.user_b : conv.user_a;
    setSending(true);
    try {
      const path = `${activeId}/${crypto.randomUUID()}-${fileName}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, {
        contentType: blob.type, upsert: false,
      });
      if (upErr) throw upErr;
      const { error } = await supabase.from('messages').insert({
        conversation_id: activeId, org_id: orgId, sender_id: me, recipient_id: recipient,
        body: null,
        attachment_path: path, attachment_type, attachment_name: fileName,
        attachment_size: blob.size,
        attachment_duration_ms: extra.duration_ms ?? null,
      });
      if (error) throw error;
      await loadMessages(activeId); await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Failed to send attachment');
    } finally {
      setSending(false);
    }
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Please pick an image'); return; }
    try {
      const compressed = await compressImage(file, { maxWidth: 1600, maxHeight: 1600, quality: 0.85 });
      await uploadAndSend(compressed, 'image', compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_'));
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload image');
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      recordChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) recordChunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const duration_ms = Date.now() - recordStartRef.current;
        const { ext } = audioInfo(blob);
        await uploadAndSend(blob, 'audio', `voice-note.${ext}`, { duration_ms });
      };
      mediaRecorderRef.current = mr;
      recordStartRef.current = Date.now();
      mr.start();
      setRecording(true);
      setRecordSecs(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSecs(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 250);
    } catch (err: any) {
      toast.error(err.message || 'Microphone permission denied');
    }
  };

  const stopRecording = (cancel = false) => {
    const mr = mediaRecorderRef.current;
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
    setRecording(false);
    if (!mr) return;
    if (cancel) {
      mr.ondataavailable = null as any;
      mr.onstop = () => mr.stream.getTracks().forEach(t => t.stop());
    }
    if (mr.state !== 'inactive') mr.stop();
    mediaRecorderRef.current = null;
  };

  const handleSignOut = async () => { await supabase.auth.signOut(); navigate('/'); };

  if (roleLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"/></div>;
  }

  const activeConv = conversations.find(c => c.id === activeId);
  const messagingDisabled = policy === 'disabled';

  const fmtDur = (ms?: number | null) => {
    if (!ms) return '';
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-gradient-to-br from-background via-background to-secondary/10">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-8 sm:h-10" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </div>
            </div>
          </header>

          <div className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold flex items-center gap-2">
                <MessageSquare className="h-5 w-5 sm:h-6 sm:w-6" /> Messages
              </h1>
              {!messagingDisabled && (
                <Dialog open={newDialogOpen} onOpenChange={setNewDialogOpen}>
                  <DialogTrigger asChild>
                    <Button><Plus className="h-4 w-4 mr-2" />New message</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Start a conversation</DialogTitle></DialogHeader>
                    <div className="space-y-2 max-h-96 overflow-auto">
                      {profiles.filter(p => p.id !== me && canMessage(p.id)).map(p => (
                        <button key={p.id} className="w-full flex items-center gap-3 p-2 rounded hover:bg-muted text-left"
                          onClick={() => startConversation(p.id)}>
                          <Avatar><AvatarFallback>{p.name.charAt(0).toUpperCase()}</AvatarFallback></Avatar>
                          <div>
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-muted-foreground">{p.email}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            {messagingDisabled ? (
              <Card className="p-8 text-center text-muted-foreground">
                Messaging is disabled by your organisation administrator.
              </Card>
            ) : (
              <Card className="grid grid-cols-1 md:grid-cols-3 h-[calc(100vh-220px)] overflow-hidden">
                <div className={cn("border-r overflow-y-auto", activeId && "hidden md:block")}>
                  {conversations.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground text-center">No conversations yet.</div>
                  ) : conversations.map(c => (
                    <button key={c.id} onClick={() => setActiveId(c.id)}
                      className={cn("w-full flex items-center gap-3 p-3 border-b hover:bg-muted/50 text-left",
                        activeId === c.id && "bg-muted")}>
                      <Avatar><AvatarFallback>{c.other?.name?.charAt(0).toUpperCase() || '?'}</AvatarFallback></Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{c.other?.name || 'Unknown'}</div>
                        <div className="text-xs text-muted-foreground truncate">{c.other?.email}</div>
                      </div>
                      {(c.unread ?? 0) > 0 && (
                        <span className="bg-primary text-primary-foreground text-xs rounded-full px-2 py-0.5">{c.unread}</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className={cn("md:col-span-2 flex flex-col", !activeId && "hidden md:flex")}>
                  {!activeConv ? (
                    <div className="flex-1 flex items-center justify-center text-muted-foreground">
                      Select a conversation
                    </div>
                  ) : (
                    <>
                      <div className="border-b p-3 flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setActiveId(null)}>
                          <ArrowLeft className="h-4 w-4" />
                        </Button>
                        <Avatar><AvatarFallback>{activeConv.other?.name?.charAt(0).toUpperCase() || '?'}</AvatarFallback></Avatar>
                        <div>
                          <div className="font-medium">{activeConv.other?.name}</div>
                          <div className="text-xs text-muted-foreground">{activeConv.other?.email}</div>
                        </div>
                      </div>
                      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-2">
                        {messages.map(m => {
                          const mine = m.sender_id === me;
                          const url = m.attachment_path ? signedUrls[m.attachment_path] : undefined;
                          return (
                            <div key={m.id} className={cn("max-w-[75%] rounded-lg px-3 py-2 text-sm",
                              mine ? "bg-primary text-primary-foreground ml-auto" : "bg-muted")}>
                              {m.attachment_type === 'image' && url && (
                                <a href={url} target="_blank" rel="noreferrer">
                                  <img src={url} alt={m.attachment_name || 'image'}
                                    className="rounded-md max-h-64 w-auto mb-1" />
                                </a>
                              )}
                              {m.attachment_type === 'audio' && url && (
                                <audio controls src={url} className="max-w-full mb-1" />
                              )}
                              {m.attachment_type === 'image' && !url && (
                                <div className="flex items-center gap-1 opacity-70"><ImageIcon className="h-4 w-4" /> Loading…</div>
                              )}
                              {m.body && <div className="whitespace-pre-wrap break-words">{m.body}</div>}
                              <div className="text-[10px] mt-1 opacity-70 flex items-center gap-2">
                                <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                {m.attachment_type === 'audio' && m.attachment_duration_ms ? (
                                  <span>{fmtDur(m.attachment_duration_ms)}</span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {recording ? (
                        <div className="border-t p-3 flex items-center gap-3">
                          <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                          <span className="text-sm flex-1">Recording… {Math.floor(recordSecs / 60)}:{String(recordSecs % 60).padStart(2, '0')}</span>
                          <Button type="button" variant="ghost" size="icon" onClick={() => stopRecording(true)} aria-label="Cancel">
                            <X className="h-4 w-4" />
                          </Button>
                          <Button type="button" size="icon" onClick={() => stopRecording(false)} aria-label="Send recording">
                            <Send className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <form onSubmit={sendMessage} className="border-t p-3 flex gap-2 items-center">
                          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} />
                          <Button type="button" variant="ghost" size="icon" disabled={sending}
                            onClick={() => fileInputRef.current?.click()} aria-label="Attach image">
                            <Paperclip className="h-4 w-4" />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" disabled={sending}
                            onClick={startRecording} aria-label="Record voice note">
                            <Mic className="h-4 w-4" />
                          </Button>
                          <Input value={input} onChange={(e) => setInput(e.target.value)}
                            placeholder="Type a message..." disabled={sending} />
                          <Button type="submit" size="icon" disabled={sending || !input.trim()}>
                            <Send className="h-4 w-4" />
                          </Button>
                        </form>
                      )}
                    </>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default Messages;
