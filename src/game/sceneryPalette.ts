import type { Avatar } from './types'

// Keep hazards and rewards recognisable while the park changes with the runner.
export const scenery = {
  girl: {
    sky: '#9fd6ff', haze: '#ffe4ee', towers: ['#b7c5df', '#ccbcd7', '#a8cbce'],
    lawn: '#98d3a1', horizon: '#c4e7c1', hill: '#bfe4c2',
    curb: '#f2b3cf', marker: '#f0a4c4', stones: '#f7c9dc',
    road: '#c0afbf', pavement: '#e8dfe4', sleepers: '#aa9ba9', rails: '#f3e6ed',
    canopy: '#eb92b6', leaves: '#f8b4d0', buds: '#ffe0ed',
    accent: '#a33270', flower: '#f48eaa', light: '#ffb5ca', shade: '#d56b89',
    bus: '#46a197', roof: '#a9e2d1', side: '#367283',
  },
  boy: {
    sky: '#74bdeb', haze: '#d6f5fd', towers: ['#97b7d1', '#8cc6ce', '#adbedf'],
    lawn: '#68b5a3', horizon: '#b9e2d9', hill: '#a3d7cc',
    curb: '#69adcc', marker: '#599dbf', stones: '#caedfa',
    road: '#819fb5', pavement: '#cfdfec', sleepers: '#768d9d', rails: '#e3f4ff',
    canopy: '#4ea99e', leaves: '#86d4bb', buds: '#daf8cb',
    accent: '#17648c', flower: '#65b7dc', light: '#b4e8ff', shade: '#3d83ab',
    bus: '#4582b6', roof: '#a2dff2', side: '#365f94',
  },
} satisfies Record<Avatar, Record<string, string | string[]>>

export type SceneryPalette = typeof scenery.girl
