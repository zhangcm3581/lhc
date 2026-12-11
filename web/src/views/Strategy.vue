<script setup>
import { onUnmounted, ref } from 'vue'
const frame = ref(null)
const height = ref(1200)
let observer
function resizeFrame() {
  observer?.disconnect()
  const body = frame.value?.contentDocument?.body
  if (!body) return
  const resize = () => { height.value = Math.ceil(body.getBoundingClientRect().height) + 2 }
  observer = new ResizeObserver(resize)
  observer.observe(body)
  resize()
}
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <iframe ref="frame" src="/strategy.html?embedded=1" title="策略模拟" :style="{ height: height + 'px' }" @load="resizeFrame" />
</template>

<style scoped>
iframe { display: block; width: 100%; border: 0; }
</style>
