// The scene boots from low-resolution previews and streams the originals in
// afterwards. Everything that streams goes through this queue so the bytes
// that change the picture most land first, whichever component asked.
export const UPGRADE_PRIORITY = {
  lighting: 0,
  inView: 1,
  offscreen: 2
} as const

type Priority = (typeof UPGRADE_PRIORITY)[keyof typeof UPGRADE_PRIORITY]

interface Job {
  priority: Priority
  run: () => Promise<void>
  settle: () => void
}

const CONCURRENCY = 6

const jobs: Job[] = []
let active = 0
let scheduled = false

const pump = () => {
  while (active < CONCURRENCY && jobs.length > 0) {
    let next = 0
    for (let i = 1; i < jobs.length; i++) {
      if (jobs[i].priority < jobs[next].priority) next = i
    }
    const [job] = jobs.splice(next, 1)

    active++
    job
      .run()
      .catch((error) => {
        // The preview stays on screen, so a failed upgrade costs sharpness only.
        console.warn("[scene] texture upgrade failed:", error)
      })
      .finally(() => {
        active--
        job.settle()
        pump()
      })
  }
}

/** Resolves once the job has run, whether or not it succeeded. */
export const enqueueUpgrade = (priority: Priority, run: Job["run"]) => {
  const settled = new Promise<void>((settle) => {
    jobs.push({ priority, run, settle })
  })

  // Not synchronously: the first caller would fill every slot before a
  // higher-priority one, enqueuing in the same tick, had a say.
  if (!scheduled) {
    scheduled = true
    setTimeout(() => {
      scheduled = false
      pump()
    }, 0)
  }

  return settled
}
