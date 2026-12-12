import { useEffect, useRef, useState } from 'react';
import type Quill from 'quill';
import DOMPurify from 'dompurify';

type Detail = { html?: string; delta?: string };
type Notify = (message: string, type: 'error') => void;

function loadContents(editor: Quill, detail: Detail) {
  if (detail.delta) {
    try {
      const delta = JSON.parse(detail.delta);
      if (Array.isArray(delta?.ops)) {
        editor.setContents(delta, 'silent');
        return;
      }
    } catch {
      // Legacy activities can contain only HTML or an unreadable Delta.
    }
  }
  if (detail.html) editor.clipboard.dangerouslyPasteHTML(DOMPurify.sanitize(detail.html), 'silent');
}

async function readDetail(id: string, signal: AbortSignal): Promise<Detail> {
  const response = await fetch('/api/activity/community/' + id, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('获取活动详情失败');
  return (await response.json()) ?? {};
}

export function useActivityEditor(
  id: string | undefined,
  upload: (file: File) => Promise<string>,
  notify: Notify,
) {
  const editorRef = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: string; save: () => Promise<void> } | null>(null);
  const [isLoadingDetail, setLoading] = useState(false);
  const [isSavingDetail, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState('');
  const [autoSaveCountdown, setCountdown] = useState(0);

  useEffect(() => {
    const host = editorRef.current;
    if (!id || !host) return;

    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setInterval> | undefined;
    let instance: Quill | undefined;
    let toolbar: HTMLElement | undefined;

    function stopTimer() {
      clearInterval(timer);
      timer = undefined;
      setCountdown(0);
    }

    async function init(activityId: string, element: HTMLElement) {
      setLoading(true);
      setSaving(false);
      setLastSaved('');
      setCountdown(0);
      const [{ default: Quill }, detail] = await Promise.all([
        import('quill'), readDetail(activityId, signal),
      ]);
      if (signal.aborted) return;

      const embed = (kind: 'image' | 'video') => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = kind + '/*';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file || signal.aborted) return;
          try {
            const url = await upload(file);
            if (signal.aborted) return;
            const range = editor.getSelection(true);
            editor.insertEmbed(range.index, kind, url);
          } catch (error) {
            if (!signal.aborted) notify(error instanceof Error ? error.message : '上传失败', 'error');
          }
        };
        input.click();
      };
      const editor = new Quill(element, {
        theme: 'snow',
        placeholder: '请输入活动详情...',
        modules: {
          toolbar: {
            container: [
              ['bold', 'italic', 'underline', 'strike'], [{ color: [] }, { background: [] }],
              ['clean'], [{ list: 'ordered' }], [1, 2, 3, 4, 5, 6].map(header => ({ header })), ['image'],
            ],
            handlers: { image: () => embed('image'), video: () => embed('video') },
          },
        },
      });
      instance = editor;
      toolbar = (editor.getModule('toolbar') as { container: HTMLElement }).container;
      loadContents(editor, detail);
      let savedDelta = JSON.stringify(editor.getContents());
      let saving = false;

      async function save() {
        if (saving || signal.aborted) return;
        stopTimer();
        const html = editor.root.innerHTML;
        const delta = JSON.stringify(editor.getContents());
        if (editor.getLength() === 1 && !editor.getText().trim()) return;
        saving = true;
        setSaving(true);
        try {
          const response = await fetch('/api/activity/community', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ activite_id: activityId, html, delta }),
          });
          if (!response.ok) throw new Error('保存活动详情失败');
          if (signal.aborted) return;
          savedDelta = delta;
          setLastSaved(new Date().toLocaleTimeString('zh-CN'));
        } catch (error) {
          if (!signal.aborted) notify(error instanceof Error ? error.message : '保存活动详情失败', 'error');
        } finally {
          saving = false;
          if (!signal.aborted) setSaving(false);
        }
      }

      active.current = { id: activityId, save };
      editor.on('text-change', () => {
        stopTimer();
        if (JSON.stringify(editor.getContents()) === savedDelta) return;
        let seconds = 60;
        setCountdown(seconds);
        timer = setInterval(() => {
          if (seconds > 0) setCountdown(--seconds);
          if (seconds === 0 && !saving) void save();
        }, 1000);
      });
    }

    void init(id, host).catch(error => {
      if (!signal.aborted) notify(error instanceof Error ? error.message : '初始化编辑器失败', 'error');
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });

    return () => {
      controller.abort();
      clearInterval(timer);
      active.current = null;
      instance?.off('text-change');
      toolbar?.remove();
      host.replaceChildren();
    };
  }, [id, notify, upload]);

  const saveCommunityDetail = () => {
    if (active.current && active.current.id === id) return active.current.save();
  };
  return { editorRef, saveCommunityDetail, isLoadingDetail, isSavingDetail, lastSaved, autoSaveCountdown };
}
