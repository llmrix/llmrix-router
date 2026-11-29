import { motion } from 'motion/react'
import { ChatView } from './Thread'
import { useThreadStore } from '../store/threadStore'

export function ThreadChat({ threadId }: { threadId: string }) {
  const pendingMessage = useThreadStore(state => state.pendingMessage)
  const consumeMessage = useThreadStore(state => state.consumeMessage)

  return (
    <motion.div key={threadId} className="h-full min-h-0 overflow-hidden bg-gray-50 dark:bg-gray-950"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
      <ChatView
        threadId={threadId}
        initialMessage={pendingMessage?.threadId === threadId ? pendingMessage.content : undefined}
        initialFiles={pendingMessage?.threadId === threadId ? pendingMessage.files : undefined}
        onInitialMessageSent={() => consumeMessage(threadId)}
      />
    </motion.div>
  )
}
