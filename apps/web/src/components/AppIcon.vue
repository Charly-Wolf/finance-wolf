<script setup lang="ts">
import { computed } from 'vue'
import { categoryGlyphs } from './categoryGlyphs'

const logos = ['arba', 'arca', 'ezeiza', 'monotributo'] as const
/** Our own drawings in colour; unlike a logo they have no frame. */
const drawings = ['usd-purchase'] as const

const props = defineProps<{
  name:
    | 'user'
    | 'users'
    | 'logout'
    | 'eye'
    | 'eyeOff'
    | 'home'
    | 'list'
    | 'plus'
    | 'scale'
    | 'more'
    | 'trendDown'
    | 'trendUp'
    | 'gear'
    | 'chevron'
    | 'chevronsDown'
    | 'external'
    | 'copy'
    | 'check'
    | 'clock'
    | 'alert'
    | 'drop'
    | 'building'
    | 'briefcase'
    | 'zap'
    | 'landmark'
    | 'repeat'
    | 'close'
    | 'wallet'
    | 'file'
    | 'swap'
    | 'wrench'
    | 'plane'
    | 'dollar'
    | 'sparkle'
    | 'pencil'
    | 'ban'
    | 'search'
    | 'sliders'
    | 'stars'
    | 'mic'
    | 'insert'
    | keyof typeof categoryGlyphs
    | (typeof logos)[number]
    | (typeof drawings)[number]
}>()

const drawing = computed(() =>
  (drawings as readonly string[]).includes(props.name) ? `/logos/${props.name}.svg` : undefined,
)

// Files in public/: an imported image this small would be inlined as data:, which the CSP blocks.
const logo = computed(() =>
  (logos as readonly string[]).includes(props.name) ? `/logos/${props.name}.png` : undefined,
)
</script>

<template>
  <img v-if="logo" class="icon logo-image" :src="logo" alt="" />
  <img v-else-if="drawing" class="icon drawing" :src="drawing" alt="" />
  <svg v-else class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="name === 'home'">
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </template>
    <template v-else-if="name === 'list'">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </template>
    <template v-else-if="name === 'plus'">
      <path d="M12 5v14M5 12h14" />
    </template>
    <template v-else-if="name === 'scale'">
      <path
        d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a2.5 2.5 0 0 0 5 0zM20 7l-2.5 6a2.5 2.5 0 0 0 5 0z"
      />
    </template>
    <template v-else-if="name === 'chevron'">
      <path d="m9 18 6-6-6-6" />
    </template>
    <template v-else-if="name === 'chevronsDown'">
      <path d="m7 6 5 5 5-5M7 13l5 5 5-5" />
    </template>
    <template v-else-if="name === 'gear'">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
      />
    </template>
    <template v-else-if="name === 'more'">
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </template>
    <template v-else-if="name === 'trendDown'">
      <path d="m3 7 7 7 4-4 7 7M15 17h6v-6" />
    </template>
    <template v-else-if="name === 'trendUp'">
      <path d="m3 17 7-7 4 4 7-7M15 7h6v6" />
    </template>
    <template v-else-if="name === 'external'">
      <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </template>
    <template v-else-if="name === 'stars'">
      <path d="M9 5l1.9 5.1L16 12l-5.1 1.9L9 19l-1.9-5.1L2 12l5.1-1.9z" />
      <path d="M18 2l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z" />
    </template>
    <template v-else-if="name === 'copy'">
      <rect width="13" height="13" x="9" y="9" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="m20 6-11 11-5-5" />
    </template>
    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </template>
    <template v-else-if="name === 'alert'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4M12 16h.01" />
    </template>
    <template v-else-if="name === 'drop'">
      <path
        d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5S12.5 5.5 12 3c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7z"
      />
    </template>
    <template v-else-if="name === 'building'">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path
        d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"
      />
    </template>
    <template v-else-if="name === 'zap'">
      <path d="M13 2 3 14h9l-1 8 10-12h-9z" />
    </template>
    <template v-else-if="name === 'landmark'">
      <path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2 4 7h16z" />
    </template>
    <template v-else-if="name === 'repeat'">
      <path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" />
    </template>
    <template v-else-if="name === 'wallet'">
      <path
        d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2"
      />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </template>
    <template v-else-if="name === 'file'">
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
      <path d="M14 2v5h5M16 13H8M16 17H8M10 9H8" />
    </template>
    <template v-else-if="name === 'swap'">
      <path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
    </template>
    <template v-else-if="name === 'wrench'">
      <path
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"
      />
    </template>
    <template v-else-if="name === 'plane'">
      <path
        d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
      />
    </template>
    <template v-else-if="name === 'dollar'">
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </template>
    <template v-else-if="name === 'sparkle'">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    </template>
    <template v-else-if="name === 'pencil'">
      <path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z" />
    </template>
    <template v-else-if="name === 'mic'">
      <rect width="6" height="12" x="9" y="2" rx="3" />
      <path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4" />
    </template>
    <path v-else-if="name === 'insert'" d="M17 17 7 7M7 17V7h10" />
    <template v-else-if="name === 'ban'">
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </template>
    <template v-else-if="name === 'sliders'">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </template>
    <template v-else-if="name === 'user'">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </template>
    <template v-else-if="name === 'users'">
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21a7 7 0 0 1 14 0M16 4.1a4 4 0 0 1 0 7.8M18.5 14.5A7 7 0 0 1 22 21" />
    </template>
    <path
      v-else-if="name === 'logout'"
      d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
    />
    <template v-else-if="name === 'eye'">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </template>
    <path
      v-else-if="name === 'eyeOff'"
      d="M10.7 5.1A11 11 0 0 1 12 5c6.5 0 10 7 10 7a14 14 0 0 1-2.2 3M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c2 0 3.7-.6 5.1-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"
    />
    <template v-else-if="name === 'close'">
      <path d="M18 6 6 18M6 6l12 12" />
    </template>
    <path v-else :d="categoryGlyphs[name as keyof typeof categoryGlyphs]" />
  </svg>
</template>

<style scoped>
.icon {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: none;
}

.drawing {
  width: 36px;
  height: 36px;
}

.logo-image {
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
}
</style>
