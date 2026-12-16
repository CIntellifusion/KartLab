// Decode a local Blob separately so scrubbing the visible player doesn't affect analysis.
function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const cleanup = () => {
      clearTimeout(timer)
      video.removeEventListener(event, done)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
    }
    function done() {
      cleanup()
      resolve()
    }
    function fail() {
      cleanup()
      reject(signal.reason ?? new Error('无法读取这一段视频，请转为 H.264 MP4，或改用手动画线。'))
    }
    const timer = setTimeout(fail, 15000)
    video.addEventListener(event, done)
    video.addEventListener('error', fail)
    signal.addEventListener('abort', fail)
  })
}

export async function sample(url, start, end, signal, progress) {
  if (end - start < 5 || end - start > 180)
    throw new Error('自动采样支持 5 至 180 秒的单圈。请检查过线标记，或改用手动画线。')
  const decoder = document.createElement('video')
  decoder.muted = true
  decoder.playsInline = true
  decoder.preload = 'auto'
  const plane = document.createElement('canvas')
  plane.width = 192
  plane.height = 108
  const ctx = plane.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  const frames = []
  try {
    decoder.src = url
    await waitFor(decoder, 'loadeddata', signal)
    const count = Math.round((end - start) * 6)
    for (let i = 0; i <= count; i++) {
      const time = start + ((end - start) * i) / count
      // At EOF some decoders return a blank frame.
      const seek = Math.min(time, decoder.duration - 0.001)
      if (decoder.currentTime !== seek) {
        decoder.currentTime = seek
        await waitFor(decoder, 'seeked', signal)
      }
      signal.throwIfAborted()
      ctx.drawImage(decoder, 0, 0, plane.width, plane.height)
      const { data } = ctx.getImageData(0, 0, plane.width, plane.height)
      const gray = new Uint8Array(data.length / 4)
      for (let j = 0; j < gray.length; j++) {
        const k = 4 * j
        gray[j] = (data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8
      }
      frames.push({ time, gray })
      if (i % 5 === 0) progress(Math.floor((100 * i) / count))
    }
    return frames
  } finally {
    decoder.removeAttribute('src')
    decoder.load()
  }
}
