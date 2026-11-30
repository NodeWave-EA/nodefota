<script setup lang="ts">
interface ProfileNavLink {
  label: string
  icon: string
  to: string
  exact?: boolean
}

const route = useRoute()
const linkEls = ref<(HTMLElement | null)[]>([])

const navLinks: ProfileNavLink[] = [
  {
    label: 'Personal Info',
    icon: 'i-lucide-user-cog',
    to: '/dashboard/profile',
    exact: true,
  },
  {
    label: 'Security & Passkeys',
    icon: 'i-lucide-fingerprint',
    to: '/dashboard/profile/security',
  },
  {
    label: 'Connected Identities',
    icon: 'i-lucide-link-2',
    to: '/dashboard/profile/connections',
  },
  {
    label: 'Account Management',
    icon: 'i-lucide-shield-alert',
    to: '/dashboard/profile/account',
  },
]

function isTabActive(link: ProfileNavLink): boolean {
  if (link.exact)
    return route.path === link.to
  return route.path === link.to || route.path.startsWith(`${link.to}/`)
}

// Plain mutable array avoids Vue reactive() deep type recursion on @nuxt/ui ButtonProps
const bubbleTargetLinks: Array<{ to: string }> = navLinks.map(link => ({
  to: link.exact && route.path !== link.to
    ? '__inactive__'
    : link.to,
}))

function syncBubbleTargetLinks() {
  navLinks.forEach((link, idx) => {
    const target = bubbleTargetLinks[idx]
    if (target) {
      target.to = link.exact && route.path !== link.to
        ? '__inactive__'
        : link.to
    }
  })
}

const {
  setLinkRef: setBubbleLinkRef,
  setHoveredIndex,
  isReady,
  bubbleStyles,
  updateBubblePosition,
} = useNavBubble(route, bubbleTargetLinks as any)

function handleSetRef(el: Element | ComponentPublicInstance | null, index: number) {
  setBubbleLinkRef(el, index)
  if (!el) {
    linkEls.value[index] = null
    return
  }
  linkEls.value[index] = '$el' in el
    ? (el.$el as HTMLElement)
    : (el as HTMLElement)
}

function scrollActiveTabIntoView() {
  const activeIdx = navLinks.findIndex(isTabActive)
  const el = activeIdx >= 0
    ? linkEls.value[activeIdx]
    : null
  el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
}

onMounted(() => {
  syncBubbleTargetLinks()
  void nextTick(() => {
    void updateBubblePosition()
    scrollActiveTabIntoView()
  })
})

watch(
  () => route.path,
  () => {
    syncBubbleTargetLinks()
    void nextTick(() => {
      void updateBubblePosition()
      scrollActiveTabIntoView()
    })
  },
)
</script>

<template>
  <nav
    aria-label="Operator Profile Navigation"
    class="w-full border-b border-default bg-elevated/25"
  >
    <div
      class="overflow-x-auto px-4 scrollbar-none [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      @mouseleave="setHoveredIndex(null)"
    >
      <div class="relative inline-flex min-w-max items-center gap-1 py-1.5">
        <!-- Sliding Nav Bubble -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-1.5 left-0 rounded-xs border border-primary/30 bg-primary/10"
          :class="isReady ? 'transition-all duration-200 ease-out' : ''"
          :style="bubbleStyles"
        />

        <UButton
          v-for="(link, index) in navLinks"
          :key="link.to"
          :ref="(el) => handleSetRef(el, index)"
          :to="link.to"
          :icon="link.icon"
          :label="link.label"
          color="neutral"
          variant="ghost"
          size="xs"
          class="relative z-10 shrink-0 whitespace-nowrap rounded-xs px-3 py-2 font-mono text-xs transition-colors"
          :class="isTabActive(link) ? 'font-bold text-primary' : 'text-muted hover:text-highlighted'"
          @mouseenter="setHoveredIndex(index)"
          @focus="setHoveredIndex(index)"
          @blur="setHoveredIndex(null)"
        />
      </div>
    </div>
  </nav>
</template>
