import { useCallback } from 'react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { useLocation } from 'wouter'
import type { ChatFilePart } from '@llmrix/shared/services/api'
import { WelcomeView } from './Thread'
import { useThreadStore } from '../store/threadStore'
import { useTranslations } from '../i18n/useTranslations'

export function ThreadWelcome() {
  const [, navigate] = useLocation()
  const createThread = useThreadStore(state => state.createThread)
  const queueMessage = useThreadStore(state => state.queueMessage)
  const threadLabels = useTranslations('thread')

  const handleSend = useCallback(async (query: string, files?: ChatFilePart[]) => {
    const titleSource = query.trim() || files?.[0]?.fileName || threadLabels.newChatDefault
    try {
      const thread = await createThread(titleSource.slice(0, 30))
      queueMessage(thread.threadId, query, files)
      navigate(`/thread/${encodeURIComponent(thread.threadId)}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : threadLabels.errorPrefix)
    }
  }, [createThread, navigate, queueMessage, threadLabels.newChatDefault, threadLabels.errorPrefix])

  return (
    <motion.div className="h-full min-h-0 overflow-hidden bg-gray-50 dark:bg-gray-950"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
      <WelcomeView onSend={handleSend} />
    </motion.div>
  )
}
