import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { VApp } from 'vuetify/components'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import { createRouter, createWebHistory } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { i18n } from '@/plugins/i18n'
import MobileBottomNav from '@/components/MobileBottomNav.vue'
import TopBar from '@/components/TopBar.vue'
import { RouteNames } from '@/router/route-names'

const page = { template: '<div/>' }
const routes = [
  { path: '/', component: page },
  { path: '/dashboard', component: page },
  { path: '/printer-grid', component: page },
  { path: '/files', component: page },
  { path: '/cameras', component: page },
  { path: '/jobs', name: RouteNames.PrintJobs, component: page }
]
const desktopWidth = window.innerWidth

async function mountWithRouter(component: any, path: string, width: number) {
  window.innerWidth = width
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createWebHistory(), routes })
  await router.push(path)
  await router.isReady()
  let inner: any
  const wrapper = mount(
    { render: () => h(VApp, () => h(component, { ref: (r: any) => (inner = r) })) },
    {
      global: {
        plugins: [createVuetify(), pinia, router, i18n, [VueQueryPlugin, { queryClient: new QueryClient() }]],
        stubs: { PrinterStatusMenu: true, QueueMenu: true, PrintJobsMenu: true, NotificationMenu: true, HelpOverlay: true }
      }
    }
  )
  await flushPromises()
  return { wrapper, inner }
}

afterEach(() => {
  window.innerWidth = desktopWidth
})

describe('mobile navigation', () => {
  it.each([
    ['/dashboard', 'home'],
    ['/printer-grid', 'printers'],
    ['/jobs?tab=queue', 'queue'],
    ['/files', 'files'],
    ['/jobs?tab=timeline', 'more'],
    ['/jobs', 'more'],
    ['/cameras', 'more']
  ])('lights up the bottom tab of %s', async (path, tab) => {
    const { inner } = await mountWithRouter(MobileBottomNav, path, 400)
    expect(inner.navValue).toBe(tab)
  })

  it('keeps only the notifications and the account in the top bar of a phone', async () => {
    const { wrapper } = await mountWithRouter(TopBar, '/dashboard', 400)
    expect(wrapper.find('[data-testid="mobile-page-title"]').text()).toBe('Home')
    expect(wrapper.findComponent({ name: 'QueueMenu' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'PrinterStatusMenu' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'NotificationMenu' }).exists()).toBe(true)
  })

  it('keeps every top bar menu on a computer', async () => {
    const { wrapper } = await mountWithRouter(TopBar, '/dashboard', 1600)
    expect(wrapper.find('[data-testid="mobile-page-title"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'QueueMenu' }).exists()).toBe(true)
  })
})
