export function useCooldown() {
  const secondsLeft = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined

  function start(seconds: number) {
    const value = Math.ceil(seconds)
    if (!Number.isFinite(value) || value <= 0)
      return
    secondsLeft.value = value
    if (timer)
      clearInterval(timer)
    timer = setInterval(() => {
      secondsLeft.value -= 1
      if (secondsLeft.value <= 0) {
        secondsLeft.value = 0
        if (timer)
          clearInterval(timer)
      }
    }, 1000)
  }

  onScopeDispose(() => {
    if (timer)
      clearInterval(timer)
  })

  return { secondsLeft, start }
}
