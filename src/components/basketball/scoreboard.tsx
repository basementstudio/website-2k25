"use client"

import { useEffect } from "react"
import { create } from "zustand"

import { getTopScores, onScoreUpdate } from "@/service/supabase/client"
import { useMinigameStore } from "@/store/minigame-store"
import { cn } from "@/utils/cn"

export interface Score {
  player_name: string
  score: number
  created_at: string
  country: string
}

export const useLeaderboardScores = create<Score[]>(() => [])

export const useSyncLeaderboard = () => {
  useEffect(() => {
    let request: AbortController | undefined
    const refresh = async () => {
      request?.abort()
      const controller = new AbortController()
      request = controller
      try {
        const { data, error } = await getTopScores(controller.signal)
        if (!controller.signal.aborted && !error && Array.isArray(data)) {
          useLeaderboardScores.setState(data, true)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Failed to fetch scores:", error)
        }
      }
    }

    refresh()
    const unsubscribeScores = onScoreUpdate(refresh)
    const unsubscribeGame = useMinigameStore.subscribe((state, previous) => {
      if (previous.isGameActive && !state.isGameActive) refresh()
    })

    return () => {
      request?.abort()
      unsubscribeScores()
      unsubscribeGame()
    }
  }, [])
}

interface ScoreboardProps {
  className?: string
  isMobile?: boolean
}

export const Scoreboard = ({ className, isMobile }: ScoreboardProps) => {
  const highScores = useLeaderboardScores()

  const mobileScores = highScores.slice(0, 6)
  const topScores = isMobile ? mobileScores : highScores

  return (
    <div
      className={cn(
        "flex select-none flex-col text-f-p-mobile font-semibold lg:text-f-p",
        className
      )}
    >
      <p className="pb-1 text-brand-w2">Leaderboard:</p>
      {topScores.map((score) => (
        <div
          className={cn(
            "flex justify-between py-1",
            !isMobile && "border-b border-brand-w2/20"
          )}
          key={`${score.player_name}-${score.score}-${score.created_at}`}
        >
          <p className="uppercase text-brand-g1">
            {!isMobile && <span className="mr-1">{score.country}</span>}
            {score.player_name}
          </p>
          <p className="text-brand-w2">
            {score.score} {!isMobile && "pts"}
          </p>
        </div>
      ))}
    </div>
  )
}
