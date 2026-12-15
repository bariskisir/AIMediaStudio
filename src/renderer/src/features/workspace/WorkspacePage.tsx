import { useAppSelector } from '@renderer/state/useAppStore'
import { MediaWorkspace } from './MediaWorkspace'
import { SessionsSidebar } from './SessionsSidebar'
import styles from './Workspace.module.css'

export const WorkspacePage = (): React.JSX.Element => {
  const sidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)

  return (
    <main className={styles.page}>
      {sidebarOpen && <SessionsSidebar />}
      <div className={styles.main}>
        <MediaWorkspace />
      </div>
    </main>
  )
}
