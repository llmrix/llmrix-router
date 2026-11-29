import { useCallback, useRef, useState, type ClipboardEvent } from 'react';
import { toast } from 'sonner';
import {
  uploadChatAttachment,
  validateChatAttachment,
  type ChatFilePart,
} from '@llmrix/shared/services/api';

export type PendingChatFile = {
  attachmentId: string;
  file: File;
  status: 'uploading' | 'done' | 'error';
  result?: ChatFilePart;
  error?: string;
};

export function useChatAttachments() {
  const [pendingFiles, setPendingFiles] = useState<PendingChatFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadOne = useCallback(async (attachmentId: string, file: File) => {
    try {
      const result = await uploadChatAttachment(file);
      setPendingFiles(prev => prev.map(item =>
        item.attachmentId === attachmentId ? { ...item, status: 'done', result: { type: 'file', ...result } } : item,
      ));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      setPendingFiles(prev => prev.map(item =>
        item.attachmentId === attachmentId ? { ...item, status: 'error', error: message } : item,
      ));
    }
  }, []);

  const handleFiles = useCallback((files: FileList | File[]) => {
    const items = Array.from(files);
    if (!items.length) return;

    const accepted: File[] = [];
    for (const file of items.slice(0, Math.max(0, 4 - pendingFiles.length))) {
      const check = validateChatAttachment(file);
      if (!check.ok) {
        toast.error(`${file.name}: ${check.reason}`);
        continue;
      }
      accepted.push(file);
    }
    if (items.length + pendingFiles.length > 4) toast.error('You can attach up to four files per message.');
    if (!accepted.length) return;

    const newPending: PendingChatFile[] = accepted.map(file => ({
      attachmentId: crypto.randomUUID(),
      file,
      status: 'uploading',
    }));
    setPendingFiles(prev => [...prev, ...newPending]);
    newPending.forEach(item => void uploadOne(item.attachmentId, item.file));
  }, [pendingFiles.length, uploadOne]);

  const handlePaste = useCallback((event: ClipboardEvent) => {
    const clipboardFiles = event.clipboardData?.files;
    if (clipboardFiles && clipboardFiles.length > 0) {
      event.preventDefault();
      handleFiles(clipboardFiles);
      return;
    }
    const items = event.clipboardData?.items;
    if (!items) return;
    const pasted: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) pasted.push(file);
      }
    }
    if (pasted.length > 0) {
      event.preventDefault();
      handleFiles(pasted);
    }
  }, [handleFiles]);

  const removeFile = useCallback((attachmentId: string) => {
    setPendingFiles(prev => prev.filter(item => item.attachmentId !== attachmentId));
  }, []);

  const clearFiles = useCallback(() => setPendingFiles([]), []);

  const readyFiles = pendingFiles
    .filter(item => item.status === 'done' && item.result)
    .map(item => item.result!);

  const uploading = pendingFiles.some(item => item.status === 'uploading');
  const hasFiles = pendingFiles.length > 0;

  return {
    pendingFiles,
    fileInputRef,
    handleFiles,
    handlePaste,
    removeFile,
    clearFiles,
    readyFiles,
    uploading,
    hasFiles,
    openFilePicker: () => fileInputRef.current?.click(),
  };
}
