import * as TabsPrimitive from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type TabItem = {
  id: string
  label: string
}

type TabsProps = {
  tabs: TabItem[]
  value: string
  onValueChange: (value: string) => void
  label: string
  children: ReactNode
}

export function Tabs({ tabs, value, onValueChange, label, children }: TabsProps) {
  const { i18n } = useTranslation()
  // Radix defaults to left-to-right, which would flip Arabic pages inside tabs.
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange} dir={i18n.dir(i18n.language)}>
      <TabsPrimitive.List aria-label={label} className="mb-4 flex gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
        {tabs.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.id}
            value={tab.id}
            className="rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-600 outline-none data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:text-slate-300 dark:data-[state=active]:bg-slate-950 dark:data-[state=active]:text-white"
          >
            {tab.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {children}
    </TabsPrimitive.Root>
  )
}

export function TabPanel({ value, children }: { value: string; children: ReactNode }) {
  return <TabsPrimitive.Content value={value}>{children}</TabsPrimitive.Content>
}
