import { scenery } from './world-geometry.js'
import { landscape } from './world-terrain.js'
import { forest } from './world-forest.js'
import { settlements } from './world-settlements.js'

/** Builds the shared, deterministic diorama once per renderer. */
export function createWorld() {
  const world = scenery(63458)
  landscape(world.tile)
  forest(world.tile)
  settlements(world.tile)
  return world.finish()
}
