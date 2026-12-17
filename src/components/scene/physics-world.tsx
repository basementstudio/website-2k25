import { Physics } from "@react-three/rapier"
import dynamic from "next/dynamic"

import ErrorBoundary from "@/components/basketball/error-boundary"
import { Lamp } from "@/components/lamp"

const HoopMinigame = dynamic(
  () =>
    import("@/components/basketball/hoop-minigame").then(
      (mod) => mod.HoopMinigame
    ),
  { ssr: false }
)

export default function PhysicsWorld({
  basketball,
  paused
}: {
  basketball: boolean
  paused: boolean
}) {
  return (
    <Physics paused={paused}>
      <Lamp />
      {basketball && (
        <ErrorBoundary>
          <HoopMinigame />
        </ErrorBoundary>
      )}
    </Physics>
  )
}
