import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const CANVAS_WIDTH = 960
const CANVAS_HEIGHT = 540
const WORLD_SEGMENTS = 3
const WORLD_WIDTH = CANVAS_WIDTH * WORLD_SEGMENTS
const MAX_LEVEL = 25
const MAX_HEARTS = 3
const OUTFIT_COST = 100
const EMPTY_LEVEL_BONUS = Object.freeze({ ammoBonus: 0, extraHeart: 0, shieldCharges: 0 })
const SHRINE_OFFERS = [
  { id: 'ammo', cost: 8, icon: '▣', title: 'AMMO CACHE', detail: '+12 starting ammo', bonus: { ammoBonus: 12 } },
  { id: 'heart', cost: 12, icon: '♥', title: 'HEART RELIC', detail: '+1 starting heart', bonus: { extraHeart: 1 } },
  { id: 'shield', cost: 15, icon: '◈', title: 'SPIRIT WARD', detail: 'Blocks one hit', bonus: { shieldCharges: 1 } },
]
const levelNames = {
  1: 'CAVE ENTRANCE',
  2: 'LAVA CAVE',
  6: 'VOLCANIC FOUNDRY',
  7: 'EMERALD WILDS',
}
const sunnyPipes = [
  { x: 130, y: 420, w: 64, h: 80 },
  { x: 785, y: 420, w: 58, h: 80 },
]

function getLevelName(level = 1) {
  return levelNames[level] || `CAVE ${String(level).padStart(2, '0')}`
}

function getSafeLevel(level = 1) {
  const numericLevel = Number(level)
  return Number.isFinite(numericLevel) ? Math.max(1, Math.floor(numericLevel)) : 1
}

function getStartingAmmo(level = 1) {
  const chamber = getSafeLevel(level)
  return 24 + (chamber - 1) * 8
}

function repeatAcrossWorld(items) {
  return Array.from({ length: WORLD_SEGMENTS }, (_, segment) =>
    items.map((item, index) => ({
      ...item,
      id: segment * items.length + index,
      x: item.x + segment * CANVAS_WIDTH,
    })),
  ).flat()
}

const initialHud = {
  score: 0,
  ammo: 24,
  hearts: MAX_HEARTS,
  level: 1,
  kills: 0,
  total: 8,
  coins: 0,
  coinTotal: 0,
  won: false,
}

function makeCoins(level = 1) {
  const coins = [
    { x: 110, y: 397 }, { x: 210, y: 397 },
    { x: 410, y: 362 }, { x: 480, y: 362 },
    { x: 735, y: 397 }, { x: 830, y: 397 },
    { x: 230, y: 277 }, { x: 325, y: 277 },
    { x: 520, y: 242 }, { x: 625, y: 242 },
    { x: 790, y: 287 }, { x: 80, y: 182 },
    { x: 365, y: 162 }, { x: 470, y: 162 },
    { x: 680, y: 182 }, { x: 470, y: 77 },
    { x: 140, y: 182 }, { x: 560, y: 162 }, { x: 570, y: 77 }, { x: 860, y: 287 },
    { x: 50, y: 182 }, { x: 760, y: 242 }, { x: 430, y: 77 }, { x: 900, y: 287 },
  ]
  // Each chamber adds another layer of collectibles to the route.
  const chamberCoins = level === 1 ? coins.slice(0, 6) : level === 2 ? coins.slice(0, 16) : level === 3 ? coins.slice(0, 20) : coins
  const routeCoins = level <= 5 ? chamberCoins.map((coin) => {
    if (coin.y >= 200) return coin
    const y = coin.x < 380 ? 300 : coin.x < 600 ? 220 : coin.x < 840 ? 280 : 300
    const x = coin.x >= 320 && coin.x < 390 ? 300 : coin.x
    return { ...coin, x, y }
  }) : chamberCoins
  return repeatAcrossWorld(routeCoins).map((coin) => ({ ...coin, collected: false }))
}

function makeHammer(level = 1) {
  // The hammer waits near the far exit and can be reached without clearing every guardian.
  const x = level <= 5 ? WORLD_WIDTH - 180 : level === 6 ? WORLD_WIDTH - 310 : WORLD_WIDTH - 250
  const y = level <= 5 ? 410 : level === 6 ? 440 : 385
  return { x, y, level, collected: false }
}

function makeFireballs(level = 1) {
  if (level < 7) return []
  // Fireballs enter after the Level 7 grace period; later levels begin with them active.
  const count = Math.min(4, 2 + Math.floor((level - 7) / 5))
  return Array.from({ length: WORLD_SEGMENTS * count }, (_, index) => ({
    id: index,
    x: Math.floor(index / count) * CANVAS_WIDTH + CANVAS_WIDTH + 45 + (index % count) * 140,
    y: 478,
    radius: 13,
    speed: 3.1 + (level - 7) * 0.08 + (index % count) * 0.45,
    angle: 0,
  }))
}

function makeBirds(level = 1) {
  if (level > 5) return []
  return Array.from({ length: WORLD_SEGMENTS * 2 }, (_, id) => {
    const segment = Math.floor(id / 2)
    const dir = id % 2 === 0 ? -1 : 1
    const minX = segment * CANVAS_WIDTH - 32
    const maxX = (segment + 1) * CANVAS_WIDTH + 32
    return {
      id,
      x: dir < 0 ? maxX : minX,
      y: id % 2 === 0 ? 185 : 265,
      minX,
      maxX,
      dir,
      speed: 1.7 + (id % 2) * 0.25,
      hasEgg: id % 2 === 0,
      eggDropped: false,
      eggDropX: segment * CANVAS_WIDTH + CANVAS_WIDTH / 2,
      alive: true,
    }
  })
}

function makeAmmoPickups(level = 1) {
  const pickups = [
    { x: 205, y: 397 },
    { x: 470, y: 362 },
    { x: 790, y: 397 },
    { x: 325, y: 277 },
  ]
  const chamber = getSafeLevel(level)
  const count = chamber === 1 ? 1 : chamber < 4 ? 2 : 3
  return repeatAcrossWorld(pickups.slice(0, count)).map((pickup) => ({
    ...pickup,
    amount: 8 + Math.floor(chamber / 5),
    collected: false,
  }))
}

function makeHealthPickups(level = 1) {
  const pickups = [
    { x: 110, y: 397 },
    { x: 540, y: 242 },
    { x: 680, y: 182 },
  ]
  const count = level === 1 ? 1 : level < 4 ? 2 : 3
  return repeatAcrossWorld(pickups.slice(0, count)).map((pickup) => ({ ...pickup, collected: false }))
}

function makeEnemies(level = 1) {
  const enemies = [
    { x: 115, y: 378, w: 34, h: 38, vx: 0, vy: 0, hp: 1, alive: true, dir: 1, type: 'goomba', color: '#9b5b3f' },
    { x: 430, y: 343, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: -1, type: 'tortoise', color: '#6f9b77' },
    { x: 754, y: 378, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: 1, type: 'crab', color: '#e18b48' },
    { x: 250, y: 258, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: -1, type: 'tortoise', color: '#688c84' },
    { x: 542, y: 223, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: 1, type: 'guardian', color: '#e18b48' },
    { x: 820, y: 268, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: -1, type: 'guardian', color: '#c95b72' },
    { x: 102, y: 163, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: 1, type: 'crab', color: '#df684e' },
    { x: 690, y: 163, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: -1, type: 'tortoise', color: '#739b7a' },
    { x: 390, y: 143, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: 1, type: 'guardian', color: '#9a6e52' },
    { x: 500, y: 58, w: 34, h: 38, vx: 0, vy: 0, hp: 3, alive: true, dir: -1, type: 'guardian', color: '#b34f68' },
    { x: 150, y: 143, w: 34, h: 38, vx: 0, vy: 0, hp: 2, alive: true, dir: -1, type: 'crab', color: '#ad514e' },
    { x: 760, y: 228, w: 34, h: 38, vx: 0, vy: 0, hp: 3, alive: true, dir: 1, type: 'guardian', color: '#b07848' },
  ]
  // Chamber 6 introduces lava and guardian projectiles, so keep its enemy count readable.
  const count = level === 1 ? 4 : level === 2 ? 8 : level === 3 ? 10 : level === 6 ? 6 : 12
  const healthBonus = level >= 18 ? 2 : level >= 10 ? 1 : 0
  const speedBonus = Math.min(0.55, Math.max(0, level - 4) * 0.025)
  const sectionEnemies = enemies.slice(0, count).map((enemy, index) => ({
    ...enemy,
    hp: enemy.hp + healthBonus,
    maxHp: enemy.hp + healthBonus,
    speed: 0.7 + speedBonus,
    shotTimer: 900 + index * 260,
    attackFlash: 0,
  }))
  return repeatAcrossWorld(sectionEnemies)
}

const platforms = [
  { x: 0, y: 500, w: 960, h: 40 },
  { x: 58, y: 420, w: 205, h: 18 },
  { x: 340, y: 385, w: 180, h: 18 },
  { x: 650, y: 420, w: 235, h: 18 },
  { x: 182, y: 300, w: 178, h: 18 },
  { x: 470, y: 265, w: 192, h: 18 },
  { x: 742, y: 310, w: 165, h: 18 },
  { x: 25, y: 205, w: 172, h: 18 },
  { x: 300, y: 185, w: 210, h: 18 },
  { x: 615, y: 205, w: 190, h: 18 },
  { x: 385, y: 100, w: 210, h: 18 },
]

const sunnyPlatforms = [
  { x: 0, y: 500, w: 960, h: 40 },
  { x: 390, y: 360, w: 180, h: 18 },
  { x: 150, y: 315, w: 170, h: 18 },
  { x: 640, y: 315, w: 170, h: 18 },
  { x: 395, y: 260, w: 170, h: 18 },
]

const riverPlatforms = [
  // Level 2 introduces water gaps and stepping-stone platforms that must be jumped across.
  { x: 0, y: 420, w: 278, h: 120 },
  { x: 350, y: 448, w: 130, h: 92 },
  { x: 560, y: 420, w: 400, h: 120 },
  ...sunnyPlatforms.slice(1),
]

function getBasePlatforms(level = 1) {
  if (level === 2) return riverPlatforms
  if (level <= 5) return sunnyPlatforms
  if (level !== 6) return platforms
  // Level 6 replaces each solid floor section with stepping stones over lava.
  return [
    ...platforms.filter((platform) => platform.y < 500),
    { x: 0, y: 500, w: 90, h: 18 },
    { x: 120, y: 455, w: 92, h: 16 },
    { x: 242, y: 420, w: 88, h: 16 },
    { x: 360, y: 455, w: 92, h: 16 },
    { x: 480, y: 420, w: 88, h: 16 },
    { x: 598, y: 455, w: 92, h: 16 },
    { x: 718, y: 420, w: 88, h: 16 },
    { x: 836, y: 455, w: 124, h: 16 },
  ]
}

function getPlatforms(level = 1) {
  return Array.from({ length: WORLD_SEGMENTS }, (_, segment) =>
    getBasePlatforms(level).map((platform) => ({ ...platform, x: platform.x + segment * CANVAS_WIDTH })),
  ).flat()
}

function getPipeObstacles(level = 1) {
  if (level > 5) return []
  return Array.from({ length: WORLD_SEGMENTS }, (_, segment) =>
    sunnyPipes.map((pipe) => ({ ...pipe, x: pipe.x + segment * CANVAS_WIDTH })),
  ).flat()
}

function placeEnemiesOnPlatforms(enemies, level) {
  const levelPlatforms = getPlatforms(level)
  return enemies.map((enemy) => {
    const enemyCenter = enemy.x + enemy.w / 2
    const support = levelPlatforms
      .filter((platform) => platform.y >= enemy.y + enemy.h && enemyCenter >= platform.x && enemyCenter <= platform.x + platform.w)
      .sort((first, second) => first.y - second.y)[0]
    if (!support) return enemy

    // Keep the whole enemy and its sprite details on the platform, not just the hitbox.
    const patrolMin = support.x + 12
    const patrolMax = support.x + support.w - enemy.w - 12
    return {
      ...enemy,
      x: Math.max(patrolMin, Math.min(patrolMax, enemy.x)),
      y: support.y - enemy.h,
      patrolMin,
      patrolMax: Math.max(patrolMin, patrolMax),
    }
  })
}

function getLadders() {
  return []
}

function makePipePlants(level = 1) {
  if (level > 5) return []
  return Array.from({ length: WORLD_SEGMENTS }, (_, segment) =>
    sunnyPipes.map((pipe, index) => ({
      id: segment * sunnyPipes.length + index,
      x: segment * CANVAS_WIDTH + pipe.x + pipe.w / 2,
      pipeTop: pipe.y,
      phase: (segment * sunnyPipes.length + index) * 1150,
      exposure: 0,
      stunTimer: 0,
    })),
  ).flat()
}

function makeBroccoli(level = 1) {
  if (level > 5) return []
  return [{ id: 0, x: CANVAS_WIDTH + 480, baseY: 360, collected: false }]
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function drawText(ctx, text, x, y, size, color, align = 'left') {
  ctx.save()
  ctx.font = `700 ${size}px "Arial Black", Impact, sans-serif`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

function drawRiverWater(ctx, time) {
  const water = ctx.createLinearGradient(0, 454, 0, CANVAS_HEIGHT)
  water.addColorStop(0, '#54c9dc')
  water.addColorStop(0.35, '#319fc4')
  water.addColorStop(1, '#2476a6')
  ctx.fillStyle = water
  ctx.fillRect(0, 454, WORLD_WIDTH, CANVAS_HEIGHT - 454)
  ctx.lineWidth = 2
  for (let x = 0; x < WORLD_WIDTH; x += 74) {
    const waveY = 459 + Math.sin(time * 0.003 + x * 0.04) * 3
    ctx.strokeStyle = 'rgba(205, 250, 242, .58)'
    ctx.beginPath()
    ctx.moveTo(x, waveY)
    ctx.quadraticCurveTo(x + 18, waveY - 4, x + 37, waveY)
    ctx.quadraticCurveTo(x + 55, waveY + 4, x + 74, waveY)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(25, 111, 166, .4)'
    ctx.beginPath()
    ctx.moveTo(x + 12, waveY + 11)
    ctx.quadraticCurveTo(x + 32, waveY + 7, x + 52, waveY + 11)
    ctx.stroke()
  }
}

function drawVolcanicFloor(ctx, time, lavaTop = 505) {
  const lavaGradient = ctx.createLinearGradient(0, lavaTop, 0, CANVAS_HEIGHT)
  lavaGradient.addColorStop(0, '#e15d32')
  lavaGradient.addColorStop(0.35, '#9d302d')
  lavaGradient.addColorStop(1, '#351a2b')
  ctx.fillStyle = lavaGradient
  ctx.fillRect(0, lavaTop, CANVAS_WIDTH, CANVAS_HEIGHT - lavaTop)
  ctx.fillStyle = '#ffb43f'
  ctx.globalAlpha = 0.75
  for (let x = -20; x < CANVAS_WIDTH + 30; x += 74) {
    const wave = Math.sin(time * 0.004 + x) * 5
    ctx.fillRect(x, lavaTop + 3 + wave, 42, 3)
  }
  ctx.globalAlpha = 1
  // Distant volcanic vents and bursts make the lower room read as dangerous.
  ctx.fillStyle = '#351b2a'
  ctx.beginPath(); ctx.moveTo(430, lavaTop); ctx.lineTo(470, lavaTop - 65); ctx.lineTo(512, lavaTop); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#f58a35'
  ctx.fillRect(469, lavaTop - 53, 6, 12); ctx.fillRect(480, lavaTop - 42, 4, 9)
  ctx.fillStyle = '#ffcb58'
  ctx.fillRect(466, lavaTop - 64 + Math.round(Math.sin(time * 0.008) * 4), 5, 7)
  ctx.fillRect(487, lavaTop - 54 + Math.round(Math.sin(time * 0.01 + 1) * 3), 4, 6)
}

function drawCloud(ctx, x, y, scale = 1) {
  ctx.save()
  ctx.fillStyle = 'rgba(77, 139, 164, .18)'
  ctx.fillRect(x + 6 * scale, y + 12 * scale, 74 * scale, 11 * scale)
  ctx.fillStyle = '#f8fff2'
  ctx.beginPath()
  ctx.ellipse(x + 22 * scale, y + 12 * scale, 17 * scale, 11 * scale, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 42 * scale, y + 7 * scale, 20 * scale, 16 * scale, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 64 * scale, y + 13 * scale, 16 * scale, 10 * scale, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawPixelCloud(ctx, x, y, scale = 1) {
  ctx.fillStyle = 'rgba(61, 134, 165, .25)'
  ctx.fillRect(x + 4 * scale, y + 12 * scale, 48 * scale, 10 * scale)
  ctx.fillStyle = '#f5fff5'
  ctx.fillRect(x + 11 * scale, y + 8 * scale, 14 * scale, 14 * scale)
  ctx.fillRect(x + 21 * scale, y + 2 * scale, 20 * scale, 20 * scale)
  ctx.fillRect(x + 36 * scale, y + 9 * scale, 14 * scale, 13 * scale)
}

function drawSceneryTree(ctx, x, baseY, scale = 1, leaves = '#398b57', highlight = '#7bd36e') {
  ctx.fillStyle = '#80513d'
  ctx.fillRect(x - 5 * scale, baseY - 39 * scale, 10 * scale, 40 * scale)
  ctx.fillStyle = leaves
  ctx.beginPath()
  ctx.arc(x - 12 * scale, baseY - 40 * scale, 18 * scale, 0, Math.PI * 2)
  ctx.arc(x + 10 * scale, baseY - 43 * scale, 21 * scale, 0, Math.PI * 2)
  ctx.arc(x, baseY - 59 * scale, 21 * scale, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = highlight
  ctx.beginPath()
  ctx.arc(x - 7 * scale, baseY - 58 * scale, 8 * scale, 0, Math.PI * 2)
  ctx.arc(x + 12 * scale, baseY - 44 * scale, 7 * scale, 0, Math.PI * 2)
  ctx.fill()
}

function drawAmbientBirds(ctx, time, cameraX) {
  ctx.strokeStyle = 'rgba(35, 56, 66, .72)'
  ctx.lineWidth = 2
  const routes = [
    { direction: 1, speed: 0.024, y: 94, phase: 0 },
    { direction: -1, speed: 0.019, y: 132, phase: 170 },
    { direction: 1, speed: 0.016, y: 108, phase: 340 },
  ]
  const span = CANVAS_WIDTH + 48
  for (let index = 0; index < routes.length; index++) {
    const route = routes[index]
    const progress = ((time * route.speed + route.phase - cameraX * 0.08) % span + span) % span
    const x = route.direction > 0 ? progress - 24 : CANVAS_WIDTH + 24 - progress
    const wing = Math.sin(time * 0.02 + index) * 3
    const y = route.y
    ctx.beginPath()
    ctx.moveTo(x - 9, y + wing)
    ctx.quadraticCurveTo(x - 4, y - 2, x, y)
    ctx.quadraticCurveTo(x + 4, y - 2, x + 9, y + wing)
    ctx.stroke()
  }
}

function drawSunlitBackground(ctx, time, cameraX) {
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT)
  sky.addColorStop(0, '#69cbed')
  sky.addColorStop(0.62, '#a9e9dc')
  sky.addColorStop(1, '#89bb9d')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  const sunX = 790 - cameraX * 0.035
  ctx.fillStyle = 'rgba(255, 235, 153, .2)'
  ctx.fillRect(sunX - 27, 77, 54, 54)
  ctx.fillStyle = '#ffe99a'
  ctx.fillRect(sunX - 18, 86, 36, 36)
  ctx.fillStyle = '#fff3b6'
  ctx.fillRect(sunX - 8, 89, 9, 9)

  const cloudSpan = CANVAS_WIDTH + 220
  const cloudOffset = ((time * 0.012 - cameraX * 0.08) % cloudSpan + cloudSpan) % cloudSpan
  drawPixelCloud(ctx, ((60 + cloudOffset) % cloudSpan) - 70, 108, 1)
  drawPixelCloud(ctx, ((390 + cloudOffset * 0.7) % cloudSpan) - 70, 172, 0.8)
  drawPixelCloud(ctx, ((700 + cloudOffset * 0.45) % cloudSpan) - 70, 78, 0.68)

  ctx.fillStyle = '#78bd5c'
  ctx.beginPath()
  ctx.moveTo(0, 306); ctx.lineTo(80, 306); ctx.lineTo(80, 285); ctx.lineTo(170, 285)
  ctx.lineTo(170, 263); ctx.lineTo(280, 263); ctx.lineTo(280, 290); ctx.lineTo(400, 290)
  ctx.lineTo(400, 270); ctx.lineTo(530, 270); ctx.lineTo(530, 300); ctx.lineTo(670, 300)
  ctx.lineTo(670, 265); ctx.lineTo(790, 265); ctx.lineTo(790, 290); ctx.lineTo(CANVAS_WIDTH, 290)
  ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT); ctx.lineTo(0, CANVAS_HEIGHT); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#4f9e4f'
  ctx.beginPath()
  ctx.moveTo(0, 370); ctx.lineTo(100, 370); ctx.lineTo(100, 348); ctx.lineTo(220, 348)
  ctx.lineTo(220, 380); ctx.lineTo(360, 380); ctx.lineTo(360, 350); ctx.lineTo(500, 350)
  ctx.lineTo(500, 382); ctx.lineTo(660, 382); ctx.lineTo(660, 348); ctx.lineTo(800, 348)
  ctx.lineTo(800, 374); ctx.lineTo(CANVAS_WIDTH, 374); ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT)
  ctx.lineTo(0, CANVAS_HEIGHT); ctx.closePath(); ctx.fill()
  drawAmbientBirds(ctx, time, cameraX)
}

function drawBackground(ctx, time, cameraX = 0, level = 1) {
  if (level <= 5) {
    drawSunlitBackground(ctx, time, cameraX)
    return
  }
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT)
  gradient.addColorStop(0, '#10192b')
  gradient.addColorStop(0.56, '#1d2b40')
  gradient.addColorStop(1, '#302b35')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  const parallax = (cameraX * 0.18) % CANVAS_WIDTH
  ctx.fillStyle = '#17243a'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  for (let x = -80; x <= CANVAS_WIDTH + 80; x += 80) {
    const y = 24 + Math.abs(Math.sin((x + parallax) * 0.013)) * 32
    ctx.lineTo(x, y)
  }
  ctx.lineTo(CANVAS_WIDTH, 0)
  ctx.closePath()
  ctx.fill()

  // Uneven stalactites make the ceiling read as natural rock, not a hanging room.
  for (let index = 0; index < 11; index++) {
    const rawX = index * 112 - parallax - 32
    const x = ((rawX % (CANVAS_WIDTH + 112)) + CANVAS_WIDTH + 112) % (CANVAS_WIDTH + 112) - 56
    const height = 24 + (index % 4) * 12
    ctx.fillStyle = index % 2 ? '#202e45' : '#1a273e'
    ctx.beginPath()
    ctx.moveTo(x - 20, 0)
    ctx.lineTo(x + 20, 0)
    ctx.lineTo(x + 4, height)
    ctx.lineTo(x - 3, height * 0.72)
    ctx.closePath()
    ctx.fill()
  }

  // Distant cave walls add depth while leaving the play area open.
  ctx.fillStyle = '#1c2c40'
  ctx.beginPath()
  ctx.moveTo(0, 265)
  ctx.bezierCurveTo(130, 220, 205, 284, 330, 250)
  ctx.bezierCurveTo(460, 214, 580, 285, 700, 248)
  ctx.bezierCurveTo(810, 218, 880, 270, CANVAS_WIDTH, 238)
  ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT)
  ctx.lineTo(0, CANVAS_HEIGHT)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(92, 170, 170, .12)'
  for (let index = 0; index < 5; index++) {
    const x = ((index * 227 - cameraX * 0.1) % (CANVAS_WIDTH + 60) + CANVAS_WIDTH + 60) % (CANVAS_WIDTH + 60) - 30
    const y = 290 + (index % 3) * 54
    ctx.beginPath()
    ctx.moveTo(x, y + 18)
    ctx.lineTo(x + 8, y - 8)
    ctx.lineTo(x + 16, y + 18)
    ctx.closePath()
    ctx.fill()
  }

  for (let index = 0; index < 18; index++) {
    const x = ((index * 103 + time * (2 + index % 3) - cameraX * 0.08) % (CANVAS_WIDTH + 20) + CANVAS_WIDTH + 20) % (CANVAS_WIDTH + 20) - 10
    const y = 128 + ((index * 47) % 300)
    ctx.globalAlpha = 0.2 + (index % 4) * 0.08
    ctx.fillStyle = index % 3 ? '#91c9c4' : '#f0ce83'
    ctx.fillRect(x, y, 3, 3)
  }
  ctx.globalAlpha = 1
}

function drawForestBackground(ctx, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT)
  gradient.addColorStop(0, '#65cfe9')
  gradient.addColorStop(0.5, '#a9e6cf')
  gradient.addColorStop(1, '#9bd27e')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  // A sunny forest canopy replaces the cave scene from Level 7 onward.
  ctx.fillStyle = 'rgba(255, 238, 157, .22)'
  ctx.beginPath(); ctx.arc(790, 82, 58, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#fff0a0'
  ctx.beginPath(); ctx.arc(790, 82, 36, 0, Math.PI * 2); ctx.fill()
  const cloudDrift = (time * 0.005) % 1080
  drawCloud(ctx, (120 + cloudDrift) % 1100 - 90, 112, 0.85)
  drawCloud(ctx, (530 + cloudDrift * 0.65) % 1100 - 90, 164, 0.72)

  ctx.fillStyle = '#8bcf83'
  ctx.beginPath()
  ctx.moveTo(0, 285); ctx.bezierCurveTo(190, 230, 300, 310, 480, 262)
  ctx.bezierCurveTo(650, 220, 820, 295, 960, 248); ctx.lineTo(960, 500); ctx.lineTo(0, 500); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#4d9d65'
  ctx.beginPath()
  ctx.moveTo(0, 355); ctx.bezierCurveTo(190, 300, 330, 378, 520, 336)
  ctx.bezierCurveTo(700, 294, 840, 365, 960, 320); ctx.lineTo(960, 500); ctx.lineTo(0, 500); ctx.closePath(); ctx.fill()

  for (let index = 0; index < 12; index++) {
    const x = index * 92 - 20
    const scale = 0.72 + (index % 4) * 0.13
    drawSceneryTree(ctx, x, 395 + (index % 3) * 18, scale, index % 2 ? '#28744d' : '#318556', '#80d36c')
  }

  // Soft sunlit mist and a few firefly-like glints keep the forest lively.
  ctx.globalAlpha = 0.16
  ctx.fillStyle = '#f5fff0'
  ctx.fillRect(0, 292 + Math.sin(time * 0.001) * 5, CANVAS_WIDTH, 18)
  ctx.globalAlpha = 1
  for (let i = 0; i < 18; i++) {
    const x = (i * 97 + time * (2 + i % 3)) % 990 - 15
    const y = 145 + ((i * 53) % 270) + Math.sin(time * 0.003 + i) * 8
    ctx.globalAlpha = 0.3 + Math.abs(Math.sin(time * 0.006 + i)) * 0.38
    ctx.fillStyle = i % 2 ? '#e5fa8f' : '#fff0a0'
    ctx.fillRect(x, y, 3, 3)
  }
  ctx.globalAlpha = 1
}

function drawForestDetails(ctx) {
  // Hanging vines repeat along the route without framing the screen with dark posts.
  ctx.strokeStyle = '#376d4f'
  ctx.lineWidth = 4
  for (let segment = 0; segment < WORLD_SEGMENTS; segment++) {
    for (const localX of [104, 238, 706, 850]) {
      const x = segment * CANVAS_WIDTH + localX
      ctx.beginPath(); ctx.moveTo(x, 125); ctx.quadraticCurveTo(x - 12, 185, x + 5, 245); ctx.stroke()
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(x + 5, 175); ctx.quadraticCurveTo(x + 25, 205, x + 13, 230); ctx.stroke()
      ctx.lineWidth = 4
    }
  }
}

function drawSunnyDetails(ctx) {
  for (let segment = 0; segment < WORLD_SEGMENTS; segment++) {
    const offset = segment * CANVAS_WIDTH
    for (const pipe of sunnyPipes) drawPipe(ctx, { ...pipe, x: offset + pipe.x })
  }
}

function drawCaveDetails(ctx) {
  for (let segment = 0; segment < WORLD_SEGMENTS; segment++) {
    const offset = segment * CANVAS_WIDTH
    for (const localX of [90, 470, 850]) drawTorch(ctx, offset + localX, 174)
    for (const localX of [300, 670]) {
      const x = offset + localX
      ctx.fillStyle = 'rgba(70, 186, 177, .2)'
      ctx.beginPath(); ctx.arc(x, 462, 20, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#4ea9a1'
      ctx.beginPath(); ctx.moveTo(x - 7, 478); ctx.lineTo(x - 3, 447); ctx.lineTo(x + 1, 478); ctx.closePath(); ctx.fill()
      ctx.beginPath(); ctx.moveTo(x, 478); ctx.lineTo(x + 6, 453); ctx.lineTo(x + 10, 478); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#9be0c9'
      ctx.fillRect(x - 3, 454, 2, 9)
    }
  }
}

function drawTorch(ctx, x, y) {
  ctx.fillStyle = '#3a2d2a'
  ctx.fillRect(x - 3, y, 6, 28)
  ctx.fillStyle = '#edb64e'
  ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.quadraticCurveTo(x - 11, y + 9, x, y + 15); ctx.quadraticCurveTo(x + 11, y + 9, x, y - 4); ctx.fill()
  ctx.fillStyle = '#fff0a2'
  ctx.fillRect(x - 2, y + 1, 4, 7)
  ctx.globalAlpha = 0.14
  ctx.fillStyle = '#e9a84f'
  ctx.beginPath(); ctx.arc(x, y + 5, 28, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
}

function drawPipe(ctx, p) {
  const shaftHeight = p.h - 10
  ctx.fillStyle = '#165a35'
  ctx.fillRect(p.x + 7, p.y + 10, p.w - 14, shaftHeight)
  ctx.fillStyle = '#228a43'
  ctx.fillRect(p.x + 11, p.y + 10, 15, shaftHeight)
  ctx.fillStyle = '#56c84b'
  ctx.fillRect(p.x + 12, p.y + 11, 7, shaftHeight - 2)
  ctx.fillStyle = '#176936'
  ctx.fillRect(p.x, p.y, p.w, 14)
  ctx.fillStyle = '#54c84a'
  ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, 8)
  ctx.fillStyle = '#a2ed5d'
  ctx.fillRect(p.x + 8, p.y + 3, 10, 4)
  ctx.fillStyle = '#194e32'
  ctx.fillRect(p.x + 7, p.y + 14, p.w - 14, 3)
}

function drawPipePlant(ctx, plant, time) {
  if (plant.exposure <= 0.02) return
  const stemHeight = 34 * plant.exposure
  const centerX = Math.round(plant.x)
  const stemTop = plant.pipeTop + 8 - stemHeight
  const headY = stemTop - 2
  ctx.save()
  ctx.fillStyle = '#268a45'
  ctx.fillRect(centerX - 4, stemTop + 7, 8, Math.max(0, stemHeight - 3))
  ctx.fillStyle = '#48b54b'
  ctx.fillRect(centerX - 2, stemTop + 8, 3, Math.max(0, stemHeight - 5))
  if (plant.exposure > 0.45) {
    const jaw = Math.sin(time * 0.012 + plant.id) * 1.5
    ctx.fillStyle = '#8e3449'
    ctx.beginPath(); ctx.ellipse(centerX, headY, 18, 13, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e65a61'
    ctx.beginPath(); ctx.ellipse(centerX, headY - 2, 15, 10, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#5c2638'
    ctx.beginPath(); ctx.ellipse(centerX, headY + 3 + jaw, 10, 5, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff0cf'
    ctx.beginPath(); ctx.arc(centerX - 7, headY - 3, 2.5, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(centerX + 7, headY - 3, 2.5, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#f3d68c'
    ctx.fillRect(centerX - 5, headY + 5, 3, 3)
    ctx.fillRect(centerX + 2, headY + 5, 3, 3)
  }
  ctx.restore()
}

function drawBroccoli(ctx, broccoli, time) {
  if (broccoli.collected) return
  const x = Math.round(broccoli.x)
  const baseY = Math.round(broccoli.baseY + Math.sin(time * 0.004 + broccoli.id) * 2)
  ctx.save()
  ctx.globalAlpha = 0.2
  ctx.fillStyle = '#83e75a'
  ctx.beginPath(); ctx.ellipse(x, baseY - 22, 22, 25, 0, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = '#5caa48'
  ctx.fillRect(x - 5, baseY - 18, 10, 16)
  ctx.fillStyle = '#b5e779'
  ctx.fillRect(x - 2, baseY - 16, 3, 12)
  ctx.fillStyle = '#185b35'
  ctx.beginPath()
  ctx.arc(x - 8, baseY - 26, 9, 0, Math.PI * 2)
  ctx.arc(x, baseY - 31, 11, 0, Math.PI * 2)
  ctx.arc(x + 8, baseY - 26, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#36a84e'
  ctx.beginPath()
  ctx.arc(x - 8, baseY - 27, 6, 0, Math.PI * 2)
  ctx.arc(x, baseY - 32, 7, 0, Math.PI * 2)
  ctx.arc(x + 8, baseY - 27, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8ae05b'
  ctx.fillRect(x - 2, baseY - 36, 4, 4)
  ctx.fillRect(x - 11, baseY - 30, 3, 3)
  ctx.fillRect(x + 7, baseY - 31, 3, 3)
  ctx.restore()
}

function drawPlatform(ctx, p, theme = 'cave') {
  const forest = theme === 'forest'
  const sunny = theme === 'sunny'
  ctx.fillStyle = forest ? '#10261f' : sunny ? '#573523' : '#321f2a'
  ctx.fillRect(p.x, p.y + 5, p.w, p.h + 8)
  ctx.fillStyle = forest ? '#496e57' : sunny ? '#497d36' : '#9b5948'
  ctx.fillRect(p.x, p.y, p.w, 8)
  ctx.fillStyle = forest ? '#91a86c' : sunny ? '#9cdb52' : '#e29a63'
  ctx.fillRect(p.x + 2, p.y, p.w - 4, 3)
  ctx.fillStyle = forest ? '#2d4d3d' : sunny ? '#96522f' : '#553545'
  ctx.fillRect(p.x, p.y + 8, p.w, p.h - 2)
  ctx.fillStyle = forest ? '#56734e' : sunny ? '#653d2b' : '#875047'
  for (let x = p.x + 16; x < p.x + p.w - 5; x += 42) ctx.fillRect(x, p.y + 9, 2, 8)
}

function drawPlayer(ctx, player, time, aimPoint, dress = 'explorer') {
  const bob = player.onGround ? Math.sin(time * 0.012) * 1 : 0
  const outfit = dress === 'golden'
    ? { backpack: '#6d5427', backpackHighlight: '#d7b24f', boots: '#3b2e23', hoodie: '#d6a83f', hoodieHighlight: '#ffe08a', shorts: '#5a4528', hair: '#382b26', cap: '#b9852f', accent: '#fff0a2' }
    : { backpack: '#2e5571', backpackHighlight: '#477493', boots: '#151827', hoodie: '#d15c68', hoodieHighlight: '#ef8b70', shorts: '#252a3d', hair: '#252a3d', cap: '#bd5360', accent: '#e6b66a' }
  const x = Math.round(player.x), y = Math.round(player.y + bob)
  const aimAngle = aimPoint ? Math.atan2(aimPoint.y - (y + 25), aimPoint.x - (x + 15)) : (player.dir > 0 ? 0 : Math.PI)
  ctx.save()
  if (player.invuln > 0 && Math.floor(time / 90) % 2 === 0) ctx.globalAlpha = 0.4
  if (player.shieldCharges > 0) {
    ctx.strokeStyle = 'rgba(126, 226, 224, .82)'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.ellipse(x + 15, y + 23, 23, 29, 0, 0, Math.PI * 2); ctx.stroke()
  }
  if (player.grown) {
    ctx.translate(x + 15, y + 43)
    ctx.scale(1.1, 1.1)
    ctx.translate(-(x + 15), -(y + 43))
  }
  // Small backpack makes the playable character read as a young explorer.
  ctx.fillStyle = outfit.backpack; ctx.fillRect(x + (player.dir < 0 ? 22 : -2), y + 18, 9, 16)
  ctx.fillStyle = outfit.backpackHighlight; ctx.fillRect(x + (player.dir < 0 ? 25 : -4), y + 21, 4, 8)
  // Short legs and chunky boots.
  ctx.fillStyle = '#29324a'; ctx.fillRect(x + 8, y + 32, 7, 8); ctx.fillRect(x + 18, y + 32, 7, 8)
  ctx.fillStyle = outfit.boots; ctx.fillRect(x + 5, y + 39, 11, 4); ctx.fillRect(x + 17, y + 39, 11, 4)
  // Bright hoodie and little shorts.
  ctx.fillStyle = outfit.hoodie; ctx.fillRect(x + 6, y + 18, 20, 16)
  ctx.fillStyle = outfit.hoodieHighlight; ctx.fillRect(x + 8, y + 20, 4, 10)
  ctx.fillStyle = outfit.shorts; ctx.fillRect(x + 8, y + 31, 7, 5); ctx.fillRect(x + 18, y + 31, 7, 5)
  ctx.fillStyle = outfit.accent; ctx.fillRect(x + 13, y + 26, 6, 5)
  // Oversized kid face, hair, and cap.
  ctx.fillStyle = '#e6b66a'; ctx.fillRect(x + 6, y + 3, 20, 19)
  ctx.fillStyle = outfit.hair; ctx.fillRect(x + 5, y + 1, 22, 7); ctx.fillRect(x + 8, y - 3, 15, 4)
  ctx.fillStyle = outfit.cap; ctx.fillRect(player.dir > 0 ? x + 23 : x + 3, y + 5, 5, 4)
  ctx.fillStyle = '#141827'; ctx.fillRect(player.dir > 0 ? x + 21 : x + 8, y + 11, 3, 3)
  // A ladder pose makes the young explorer's movement clear.
  if (player.onLadder) {
    ctx.fillStyle = outfit.accent
    ctx.fillRect(x + 1, y + 20, 7, 4)
    ctx.fillRect(x + 22, y + 20, 7, 4)
    ctx.fillStyle = '#29324a'
    ctx.fillRect(x + 5, y + 34, 9, 4)
    ctx.fillRect(x + 17, y + 28, 9, 4)
  } else {
    // The kid's toy-like blaster follows the cursor when aiming.
    ctx.save()
    ctx.translate(x + 15, y + 25)
    ctx.rotate(aimAngle)
    ctx.fillStyle = '#252a3d'; ctx.fillRect(6, -3, 14, 6)
    ctx.fillStyle = '#8b94a9'; ctx.fillRect(19, -2, 5, 3)
    ctx.restore()
  }
  if (player.skateboardTimer > 0) {
    const glow = 0.45 + Math.sin(time * 0.03) * 0.15
    ctx.globalAlpha = glow
    ctx.fillStyle = '#58d3cf'
    ctx.fillRect(x + 2, y + 42, 26, 4)
    ctx.fillStyle = '#263044'
    ctx.beginPath(); ctx.arc(x + 7, y + 47, 2, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(x + 23, y + 47, 2, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

function drawCrosshair(ctx, point) {
  if (!point || !point.active) return
  ctx.save()
  ctx.translate(point.x, point.y)
  ctx.strokeStyle = '#f0d487'
  ctx.lineWidth = 2
  ctx.globalAlpha = point.down ? 1 : 0.72
  ctx.beginPath(); ctx.arc(0, 0, point.down ? 9 : 11, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = '#f0d487'; ctx.fillRect(-2, -2, 4, 4)
  ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-7, 0); ctx.moveTo(7, 0); ctx.lineTo(16, 0); ctx.moveTo(0, -16); ctx.lineTo(0, -7); ctx.moveTo(0, 7); ctx.lineTo(0, 16); ctx.stroke()
  ctx.restore()
}

function drawFireball(ctx, fireball, time) {
  const x = Math.round(fireball.x)
  const y = Math.round(fireball.y + Math.sin(time * 0.012 + fireball.id) * 1.5)
  const r = fireball.radius
  ctx.save()
  ctx.globalAlpha = 0.28
  ctx.fillStyle = '#e66b3d'
  ctx.beginPath(); ctx.ellipse(x - 9, y + 14, 24, 5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
  // A short flame trail makes the direction of the rolling hazard readable.
  ctx.fillStyle = '#b64032'
  ctx.beginPath(); ctx.moveTo(x - r + 3, y - 5); ctx.lineTo(x - r - 18, y); ctx.lineTo(x - r + 3, y + 6); ctx.closePath(); ctx.fill()
  ctx.translate(x, y)
  ctx.rotate(fireball.angle)
  ctx.fillStyle = '#8f302d'; ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#e75d35'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#ffb83f'; ctx.fillRect(-5, -7, 10, 12)
  ctx.fillStyle = '#ffe58a'; ctx.fillRect(-3, -5, 5, 6)
  ctx.restore()
}

function drawFlyingBird(ctx, bird, time) {
  const x = Math.round(bird.x)
  const y = bird.y
  const wingLift = Math.sin(time * 0.025 + bird.id) * 3
  const direction = bird.dir
  ctx.save()
  ctx.shadowColor = 'rgba(239, 121, 107, .55)'
  ctx.shadowBlur = 4
  ctx.fillStyle = '#a34a48'
  ctx.beginPath(); ctx.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - 2, y)
  ctx.quadraticCurveTo(x - 12, y - 13 - wingLift, x - 19, y - 4)
  ctx.lineTo(x - 5, y + 2); ctx.closePath(); ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x + 1, y)
  ctx.quadraticCurveTo(x + 11, y - 13 - wingLift, x + 18, y - 4)
  ctx.lineTo(x + 5, y + 2); ctx.closePath(); ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#e4bd63'
  ctx.beginPath()
  ctx.moveTo(x + direction * 8, y - 1)
  ctx.lineTo(x + direction * 15, y + 1)
  ctx.lineTo(x + direction * 8, y + 3)
  ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#ef796b'
  ctx.fillRect(x + direction * 4 - 1, y - 2, 2, 2)
  if (bird.hasEgg && !bird.eggDropped) {
    ctx.fillStyle = '#fff3d8'
    ctx.beginPath(); ctx.ellipse(x, y + 9, 4, 5, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#d8a65d'
    ctx.fillRect(x - 2, y + 8, 4, 1)
  }
  ctx.restore()
}

function drawEgg(ctx, egg) {
  if (egg.collected) return
  const x = Math.round(egg.x)
  const y = Math.round(egg.y)
  ctx.save()
  ctx.fillStyle = 'rgba(11, 17, 29, .45)'
  ctx.fillRect(x - 13, y + 11, 26, 4)
  ctx.fillStyle = '#fff0cf'
  ctx.beginPath(); ctx.ellipse(x, y, 11, 15, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#b7814f'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(x - 7, y + 2); ctx.lineTo(x - 3, y - 3); ctx.lineTo(x, y + 2); ctx.lineTo(x + 4, y - 3); ctx.lineTo(x + 7, y + 2); ctx.stroke()
  ctx.fillStyle = '#d7a35d'
  ctx.fillRect(x - 3, y - 10, 5, 3)
  ctx.restore()
}

function drawAmmoPickup(ctx, pickup, time) {
  if (pickup.collected) return
  const bob = Math.sin(time * 0.006 + pickup.x) * 2
  const x = Math.round(pickup.x)
  const y = Math.round(pickup.y + bob)
  ctx.save()
  ctx.fillStyle = 'rgba(10, 15, 27, .6)'
  ctx.fillRect(x - 16, y + 9, 32, 4)
  ctx.fillStyle = '#3a6d7d'; ctx.fillRect(x - 13, y - 10, 26, 19)
  ctx.fillStyle = '#8ed0c4'; ctx.fillRect(x - 10, y - 7, 20, 3)
  ctx.fillStyle = '#183342'; ctx.fillRect(x - 8, y - 2, 16, 8)
  ctx.fillStyle = '#f0d487'; ctx.fillRect(x - 5, y - 1, 3, 6); ctx.fillRect(x + 2, y - 1, 3, 6)
  ctx.fillStyle = '#b6f0d2'; ctx.fillRect(x - 4, y - 8, 8, 2)
  ctx.restore()
}

function drawHealthPickup(ctx, pickup, time) {
  if (pickup.collected) return
  const bob = Math.sin(time * 0.006 + pickup.x) * 2
  const x = Math.round(pickup.x)
  const y = Math.round(pickup.y + bob)
  ctx.save()
  ctx.shadowColor = 'rgba(229, 108, 97, .72)'
  ctx.shadowBlur = 9
  drawHeart(ctx, x, y, true)
  ctx.restore()
}

function drawCoin(ctx, coin, time) {
  if (coin.collected) return
  const bob = Math.sin(time * 0.005 + coin.x) * 3
  const spin = 0.72 + Math.abs(Math.sin(time * 0.008 + coin.x)) * 0.28
  const x = Math.round(coin.x)
  const y = Math.round(coin.y + bob)
  ctx.save()
  ctx.fillStyle = '#9a6c2d'
  ctx.fillRect(x - Math.round(7 * spin), y - 9, Math.round(14 * spin), 18)
  ctx.fillStyle = '#eac25b'
  ctx.fillRect(x - Math.round(5 * spin), y - 8, Math.max(2, Math.round(10 * spin)), 16)
  ctx.fillStyle = '#fff0a2'
  ctx.fillRect(x - Math.round(3 * spin), y - 6, Math.max(2, Math.round(4 * spin)), 4)
  ctx.fillStyle = '#b17b32'
  ctx.fillRect(x - Math.round(5 * spin), y + 6, Math.max(2, Math.round(10 * spin)), 2)
  ctx.restore()
}

function drawHammer(ctx, hammer, time, visible) {
  if (!visible || hammer.collected) return
  const bob = Math.sin(time * 0.008) * 3
  const x = Math.round(hammer.x), y = Math.round(hammer.y + bob)
  ctx.save()
  ctx.globalAlpha = 0.2
  ctx.fillStyle = '#f0d487'
  ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill()
  ctx.globalAlpha = 1
  ctx.translate(x, y)
  ctx.rotate(-0.55)
  ctx.fillStyle = '#754a2e'
  ctx.fillRect(-3, -1, 6, 22)
  ctx.fillStyle = '#cfaa58'
  ctx.fillRect(-13, -9, 26, 10)
  ctx.fillStyle = '#f5d47a'
  ctx.fillRect(-10, -7, 18, 3)
  ctx.fillStyle = '#9a713a'
  ctx.fillRect(8, -9, 5, 10)
  ctx.restore()
  drawText(ctx, 'HAMMER', x, y + 22, 8, '#f0d487', 'center')
}

function drawEnemy(ctx, enemy, time) {
  if (!enemy.alive) return
  if (enemy.type === 'goomba') drawGoomba(ctx, enemy, time)
  else if (enemy.type === 'crab') drawCrab(ctx, enemy, time)
  else if (enemy.type === 'tortoise') drawTortoise(ctx, enemy, time)
  else drawGuardian(ctx, enemy, time)
}

function drawGoomba(ctx, enemy, time) {
  const x = Math.round(enemy.x), y = Math.round(enemy.y)
  const walk = Math.sin(time * 0.012 + x) > 0 ? 1 : 0
  ctx.fillStyle = '#161a2a'
  ctx.fillRect(x + 3, y + 35, 29, 5)
  ctx.fillStyle = '#563329'
  ctx.fillRect(x + 3 + walk * 2, y + 30, 12, 8)
  ctx.fillRect(x + 19 - walk * 2, y + 30, 12, 8)
  ctx.fillStyle = '#75432f'
  ctx.fillRect(x + 6, y + 16, 22, 19)
  ctx.fillRect(x + 3, y + 9, 28, 12)
  ctx.fillRect(x + 8, y + 4, 18, 9)
  ctx.fillStyle = '#a96a45'
  ctx.fillRect(x + 8, y + 8, 18, 7)
  ctx.fillStyle = '#f1d2a1'
  ctx.fillRect(x + 9, y + 17, 16, 11)
  ctx.fillStyle = '#30212a'
  ctx.fillRect(x + 10, y + 15, 5, 3)
  ctx.fillRect(x + 20, y + 15, 5, 3)
  ctx.fillRect(x + 12, y + 19, 3, 5)
  ctx.fillRect(x + 20, y + 19, 3, 5)
  ctx.fillStyle = '#fff0cf'
  ctx.fillRect(x + 12, y + 19, 2, 2)
  ctx.fillRect(x + 20, y + 19, 2, 2)
  drawEnemyHealth(ctx, enemy, x, y)
}

function drawEnemyHealth(ctx, enemy, x, y) {
  const maxHp = enemy.maxHp || 2
  if (enemy.hp < maxHp) {
    ctx.fillStyle = '#efb956'; ctx.fillRect(x + 5, y - 7, 24, 3)
    ctx.fillStyle = '#bc4b4c'; ctx.fillRect(x + 5, y - 7, 24 * (enemy.hp / maxHp), 3)
  }
}

function drawCrab(ctx, enemy, time) {
  const x = Math.round(enemy.x), y = Math.round(enemy.y)
  const bob = Math.sin(time * 0.01 + x) * 1.5
  ctx.fillStyle = '#161a2a'; ctx.fillRect(x + 3, y + 34, 30, 5)
  // legs and sideways claws
  ctx.fillStyle = '#a64842'
  ctx.fillRect(x - 5, y + 22, 10, 5); ctx.fillRect(x + 29, y + 22, 10, 5)
  ctx.fillRect(x + 2, y + 30, 8, 4); ctx.fillRect(x + 25, y + 30, 8, 4)
  ctx.fillStyle = '#db6651'
  ctx.fillRect(x + 5, y + 15 + bob, 25, 18)
  ctx.fillRect(x + 9, y + 10 + bob, 17, 22)
  ctx.fillStyle = '#f0a062'
  ctx.fillRect(x + 11, y + 14 + bob, 4, 4); ctx.fillRect(x + 21, y + 14 + bob, 4, 4)
  // eyes on stalks
  ctx.fillStyle = '#df8b5a'; ctx.fillRect(x + 10, y + 5, 3, 8); ctx.fillRect(x + 23, y + 5, 3, 8)
  ctx.fillStyle = '#191e2e'; ctx.fillRect(x + 11, y + 5, 3, 3); ctx.fillRect(x + 23, y + 5, 3, 3)
  // claws
  ctx.fillStyle = '#bf4e46'; ctx.fillRect(enemy.dir > 0 ? x + 30 : x - 7, y + 17, 9, 7)
  ctx.fillStyle = '#f0a05d'; ctx.fillRect(enemy.dir > 0 ? x + 36 : x - 10, y + 13, 5, 5)
  drawEnemyHealth(ctx, enemy, x, y)
}

function drawTortoise(ctx, enemy, time) {
  const x = Math.round(enemy.x), y = Math.round(enemy.y)
  const bob = Math.sin(time * 0.006 + x) * 1
  ctx.fillStyle = '#161a2a'; ctx.fillRect(x + 2, y + 35, 31, 5)
  // sturdy feet
  ctx.fillStyle = '#3f604f'; ctx.fillRect(x + 5, y + 30, 8, 8); ctx.fillRect(x + 23, y + 30, 8, 8)
  // shell
  ctx.fillStyle = '#416758'; ctx.fillRect(x + 4, y + 13 + bob, 28, 20)
  ctx.fillStyle = '#72935f'; ctx.fillRect(x + 8, y + 7 + bob, 20, 20)
  ctx.fillStyle = '#9daf70'; ctx.fillRect(x + 13, y + 10 + bob, 10, 3)
  ctx.fillStyle = '#3c594b'; ctx.fillRect(x + 17, y + 13 + bob, 3, 16); ctx.fillRect(x + 8, y + 20 + bob, 21, 3)
  // head and little tail
  ctx.fillStyle = '#a9a369'; ctx.fillRect(enemy.dir > 0 ? x + 27 : x - 6, y + 17, 10, 11)
  ctx.fillStyle = '#1d2730'; ctx.fillRect(enemy.dir > 0 ? x + 33 : x - 7, y + 20, 3, 3)
  ctx.fillStyle = '#547462'; ctx.fillRect(enemy.dir > 0 ? x - 4 : x + 32, y + 25, 6, 5)
  drawEnemyHealth(ctx, enemy, x, y)
}

function drawGuardian(ctx, enemy, time) {
  const x = Math.round(enemy.x), y = Math.round(enemy.y)
  const wobble = Math.sin(time * 0.008 + x) * 1.5
  ctx.fillStyle = '#161a2a'; ctx.fillRect(x + 4, y + 35, 27, 5)
  ctx.fillStyle = enemy.color; ctx.fillRect(x + 4, y + 12 + wobble, 25, 25)
  ctx.fillStyle = '#22273b'; ctx.fillRect(x + 2, y + 5 + wobble, 29, 14)
  ctx.fillStyle = '#e6b66a'; ctx.fillRect(x + 7, y + 9 + wobble, 17, 10)
  ctx.fillStyle = '#efce7a'; ctx.fillRect(x + 9, y + 11 + wobble, 3, 3); ctx.fillRect(x + 18, y + 11 + wobble, 3, 3)
  ctx.fillStyle = '#25293a'; ctx.fillRect(enemy.dir > 0 ? x + 28 : x - 8, y + 20, 11, 5)
  if (enemy.attackFlash > 0 || (enemy.shotTimer > 0 && enemy.shotTimer < 380)) {
    ctx.strokeStyle = '#ffdc77'
    ctx.lineWidth = 2
    ctx.globalAlpha = enemy.attackFlash > 0 ? 1 : 0.55
    ctx.beginPath(); ctx.arc(x + 17, y + 16, 22, 0, Math.PI * 2); ctx.stroke()
    ctx.globalAlpha = 1
  }
  drawEnemyHealth(ctx, enemy, x, y)
}

function drawDoor(ctx, open, hasHammer) {
  const x = WORLD_WIDTH - 150
  const floorY = 420
  ctx.fillStyle = '#596071'
  ctx.beginPath()
  ctx.moveTo(x - 7, floorY)
  ctx.lineTo(x - 7, floorY - 38)
  ctx.lineTo(x + 2, floorY - 55)
  ctx.lineTo(x + 10, floorY - 51)
  ctx.lineTo(x + 19, floorY - 77)
  ctx.lineTo(x + 31, floorY - 70)
  ctx.lineTo(x + 42, floorY - 88)
  ctx.lineTo(x + 54, floorY - 73)
  ctx.lineTo(x + 64, floorY - 82)
  ctx.lineTo(x + 78, floorY - 56)
  ctx.lineTo(x + 86, floorY - 37)
  ctx.lineTo(x + 86, floorY)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(x + 7, floorY)
  ctx.lineTo(x + 7, floorY - 34)
  ctx.bezierCurveTo(x + 7, floorY - 84, x + 72, floorY - 84, x + 72, floorY - 34)
  ctx.lineTo(x + 72, floorY)
  ctx.closePath()
  if (open) {
    ctx.fillStyle = '#101827'
    ctx.fill()
    const glow = ctx.createRadialGradient(x + 39, floorY - 40, 2, x + 39, floorY - 40, 34)
    glow.addColorStop(0, 'rgba(246, 196, 111, .68)')
    glow.addColorStop(1, 'rgba(218, 127, 79, .05)')
    ctx.fillStyle = glow
    ctx.fillRect(x + 10, floorY - 76, 60, 75)
    drawText(ctx, 'NEXT CAVE', x + 40, floorY + 16, 8, '#f0d487', 'center')
  } else {
    ctx.fillStyle = '#7a7770'
    ctx.fill()
    ctx.strokeStyle = '#4c5158'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(x + 38, floorY - 76); ctx.lineTo(x + 34, floorY - 59); ctx.lineTo(x + 43, floorY - 49); ctx.lineTo(x + 35, floorY - 32); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + 15, floorY - 48); ctx.lineTo(x + 28, floorY - 43); ctx.lineTo(x + 24, floorY - 29); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + 59, floorY - 51); ctx.lineTo(x + 49, floorY - 44); ctx.lineTo(x + 58, floorY - 34); ctx.stroke()
    drawText(ctx, hasHammer ? 'ENTER TO SMASH' : 'SEALED', x + 40, floorY + 16, 7, hasHammer ? '#f0d487' : '#aeb8ca', 'center')
  }
}

function drawHeart(ctx, x, y, fill = true) {
  ctx.fillStyle = fill ? '#e56c61' : '#3a3d51'
  ctx.beginPath()
  ctx.moveTo(x, y + 10)
  ctx.bezierCurveTo(x + 4, y + 7, x + 12, y + 1, x + 12, y - 6)
  ctx.bezierCurveTo(x + 12, y - 14, x + 3, y - 15, x, y - 8)
  ctx.bezierCurveTo(x - 3, y - 15, x - 12, y - 14, x - 12, y - 6)
  ctx.bezierCurveTo(x - 12, y + 1, x - 4, y + 7, x, y + 10)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = fill ? '#f3a16b' : '#555a70'
  ctx.lineWidth = 1
  ctx.stroke()
  if (fill) {
    ctx.fillStyle = 'rgba(255, 224, 190, .7)'
    ctx.fillRect(x - 6, y - 8, 3, 2)
  }
}

function drawCanvasHud(ctx, hud) {
  const ammoRatio = Math.max(0, Math.min(1, hud.ammo / Math.max(1, hud.maxAmmo)))

  // Keep only essential combat info on the playfield: ammo and remaining hearts.
  drawText(ctx, 'AMMO', 28, 23, 8, '#d0d6e2')
  drawText(ctx, String(hud.ammo).padStart(2, '0'), 28, 43, 16, hud.ammo < 4 ? '#ef796b' : '#f0d487')
  ctx.fillStyle = 'rgba(10, 15, 27, .72)'
  ctx.fillRect(51, 39, 89, 8)
  ctx.strokeStyle = 'rgba(214, 224, 239, .7)'
  ctx.lineWidth = 1
  ctx.strokeRect(51.5, 39.5, 88, 7)
  ctx.fillStyle = ammoRatio <= 0.25 ? '#ef796b' : ammoRatio <= 0.5 ? '#e3bd62' : '#68d080'
  ctx.fillRect(54, 42, 83 * ammoRatio, 3)

  const heartCount = Math.max(MAX_HEARTS, hud.maxHearts || MAX_HEARTS)
  const healthPanelWidth = heartCount * 24 + (heartCount - 1) * 6 + 16
  const healthPanelX = CANVAS_WIDTH - 18 - healthPanelWidth
  ctx.fillStyle = 'rgba(8, 13, 24, .78)'
  ctx.fillRect(healthPanelX, 5, healthPanelWidth, 34)
  ctx.strokeStyle = '#53617c'
  ctx.lineWidth = 1
  ctx.strokeRect(healthPanelX + 0.5, 5.5, healthPanelWidth - 1, 33)
  for (let i = 0; i < heartCount; i++) drawHeart(ctx, healthPanelX + 20 + i * 30, 22, i < hud.hearts)
}

function TempleCanvas({ running, paused, autoPlay, onScore, onHud, onWin, onDoorEnter, onCoinCollected, onGameOver, resetKey, level, dress, bonus }) {
  const canvasRef = useRef(null)
  const keysRef = useRef(new Set())
  const gameRef = useRef(null)

  const resetGame = useCallback(() => {
    const coins = makeCoins(level)
    const enemies = placeEnemiesOnPlatforms(makeEnemies(level), level)
    const maxHearts = MAX_HEARTS + (bonus.extraHeart || 0)
    const maxAmmo = getStartingAmmo(level) + (bonus.ammoBonus || 0)
    const spawnPlatform = getPlatforms(level).find((platform) => platform.x === 0)
    gameRef.current = {
      level,
      player: { x: 52, y: (spawnPlatform?.y ?? 500) - 43, w: 30, h: 43, vx: 0, vy: 0, dir: 1, onGround: Boolean(spawnPlatform), onLadder: null, coyote: 0, jumpLock: false, invuln: 0, shieldCharges: bonus.shieldCharges || 0, skateboardTimer: 0, grown: false, jumpStrength: -10.8 },
      mouse: { x: 480, y: 270, screenX: 480, active: false, down: false },
      cameraX: 0,
      enemies, birds: makeBirds(level), pipePlants: makePipePlants(level), broccoli: makeBroccoli(level), hammer: makeHammer(level), stoneBroken: false, exitInteractLock: false, fireballs: makeFireballs(level), fireballDelay: level === 7 ? 10000 : 0, lavaTop: level === 6 ? 505 : null, ammoPickups: makeAmmoPickups(level), healthPickups: makeHealthPickups(level), enemyShots: [], coins, coinTotal: coins.length, coinsCollected: 0, eggs: [], nextEggId: 0, bullets: [], sparks: [], muzzle: null, lastShot: 0, score: 0, hearts: maxHearts, maxHearts, kills: 0, ammo: maxAmmo, maxAmmo, time: 0, doorTriggered: false, gameOver: false,
    }
  }, [level, bonus])

  useEffect(() => { resetGame() }, [resetGame, resetKey])

  useEffect(() => {
    const down = (event) => {
      const key = event.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'enter', 'a', 'd', 'w', 's', 'x', 'j', 'p'].includes(key)) event.preventDefault()
      keysRef.current.add(key)
    }
    const up = (event) => keysRef.current.delete(event.key.toLowerCase())
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    let animation
    let last = performance.now()
    const render = (now) => {
      const dt = Math.min((now - last) / 16.67, 2)
      last = now
      const game = gameRef.current
      if (!game) { animation = requestAnimationFrame(render); return }
      if (running && !paused) updateGame(game, keysRef.current, dt, now, onHud, onScore, onWin, onDoorEnter, onCoinCollected, onGameOver, autoPlay)
      drawGame(ctx, game, now, dress)
      animation = requestAnimationFrame(render)
    }
    animation = requestAnimationFrame(render)
    return () => cancelAnimationFrame(animation)
  }, [running, paused, autoPlay, onHud, onScore, onWin, onDoorEnter, onCoinCollected, onGameOver, dress])

  const updatePointer = (event) => {
    const canvas = canvasRef.current
    const game = gameRef.current
    if (!canvas || !game) return
    const rect = canvas.getBoundingClientRect()
    game.mouse.screenX = (event.clientX - rect.left) * CANVAS_WIDTH / rect.width
    game.mouse.x = game.mouse.screenX + game.cameraX
    game.mouse.y = (event.clientY - rect.top) * CANVAS_HEIGHT / rect.height
    game.mouse.active = true
  }
  const pressPointer = (event) => {
    if (event.button !== 0) return
    updatePointer(event)
    if (gameRef.current) gameRef.current.mouse.down = true
    canvasRef.current?.setPointerCapture(event.pointerId)
  }
  const releasePointer = (event) => {
    if (gameRef.current) gameRef.current.mouse.down = false
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) canvasRef.current.releasePointerCapture(event.pointerId)
  }

  return <canvas
    ref={canvasRef}
    width={CANVAS_WIDTH}
    height={CANVAS_HEIGHT}
    className="game-canvas"
    aria-label="Temple of Boom game"
    onPointerMove={updatePointer}
    onPointerDown={pressPointer}
    onPointerUp={releasePointer}
    onPointerCancel={releasePointer}
    onPointerLeave={() => { if (gameRef.current) gameRef.current.mouse.active = false }}
    onContextMenu={(event) => event.preventDefault()}
  />
}

function dropBirdEgg(game, bird) {
  if (!bird.hasEgg || bird.eggDropped) return
  bird.eggDropped = true
  game.eggs.push({ id: game.nextEggId++, x: bird.x, y: bird.y + 12, vy: 0, falling: true, collected: false })
}

function getAutoPlayControls(game) {
  const controls = new Set()
  if (game.gameOver) return controls

  const player = game.player
  if (game.stoneBroken) {
    if (game.exitInteractLock) return controls
    if (player.x > WORLD_WIDTH - 210 && player.y > 300 && player.y < 430) {
      controls.add('enter')
    } else {
      controls.add('d')
      if (player.onGround) controls.add(' ')
    }
    return controls
  }

  const playerCenterX = player.x + player.w / 2
  const playerCenterY = player.y + player.h / 2
  const ammoTarget = game.ammo > 0 && game.ammo <= 16
    ? (game.ammoPickups || [])
      .filter((pickup) => !pickup.collected)
      .sort((first, second) => Math.abs(first.x - playerCenterX) - Math.abs(second.x - playerCenterX))[0]
    : null
  const healthTarget = game.hearts < game.maxHearts
    ? (game.healthPickups || [])
      .filter((pickup) => !pickup.collected && Math.abs(pickup.y - playerCenterY) < 150)
      .sort((first, second) => Math.abs(first.x - playerCenterX) - Math.abs(second.x - playerCenterX))[0]
    : null
  const resourceTarget = healthTarget || ammoTarget

  // When ammunition or health is low, pause combat and route to a reachable
  // pickup, including one just passed, then resume moving toward the exit.
  if (resourceTarget) {
    const resourceDelta = resourceTarget.x - playerCenterX
    if (resourceDelta > 20) controls.add('d')
    else if (resourceDelta < -20) controls.add('a')
  } else {
    controls.add('d')
  }

  const target = (resourceTarget || game.ammo <= 0) ? null : game.enemies
    .filter((enemy) => enemy.alive)
    .map((enemy) => {
      const dx = enemy.x + enemy.w / 2 - playerCenterX
      const dy = enemy.y + enemy.h / 2 - playerCenterY
      const distance = Math.hypot(dx, dy)
      return { enemy, dx, dy, distance, priority: distance + (dx < -20 ? 140 : 0) }
    })
    .filter(({ dx, dy }) => Math.abs(dx) < 430 && Math.abs(dy) < 230)
    .sort((first, second) => first.priority - second.priority)[0]?.enemy
  game.autoTargetId = target?.id ?? null
  if (target && game.ammo > 0) controls.add('x')

  const pipeAhead = getPipeObstacles(game.level).some((pipe) => {
    const gap = pipe.x - (player.x + player.w)
    return gap >= -4 && gap < 100
  })
  const platforms = getPlatforms(game.level)
  const playerBottom = player.y + player.h
  const currentPlatform = player.onGround
    ? platforms
      .filter((platform) => player.x + player.w > platform.x && player.x < platform.x + platform.w && Math.abs(playerBottom - platform.y) < 5)
      .sort((first, second) => second.w - first.w)[0]
    : null
  const nextPlatform = currentPlatform
    ? platforms
      .filter((platform) => {
        const edge = currentPlatform.x + currentPlatform.w
        const verticalDelta = currentPlatform.y - platform.y
        return platform.x >= edge - 2 && platform.x <= edge + 150 && verticalDelta <= 100 && verticalDelta >= -120
      })
      .sort((first, second) => first.x - second.x)[0]
    : null
  const gapToNextPlatform = nextPlatform ? nextPlatform.x - (currentPlatform.x + currentPlatform.w) : 0
  const jumpGap = Boolean(currentPlatform && nextPlatform && gapToNextPlatform > 4 && gapToNextPlatform < 120 && currentPlatform.x + currentPlatform.w - (player.x + player.w) < 62)
  const fireballAhead = game.fireballDelay <= 0 && (game.fireballs || []).some((fireball) => {
    const dx = fireball.x - playerCenterX
    return dx > -20 && dx < 145 && Math.abs(fireball.y - playerCenterY) < 70
  })
  const enemyAhead = game.enemies.some((enemy) => {
    const gap = enemy.x - (player.x + player.w)
    const sameFloor = Math.abs((enemy.y + enemy.h) - (player.y + player.h)) < 42
    return enemy.alive && sameFloor && gap >= -4 && gap < 72
  })
  const nearbyEnemy = game.ammo <= 0 && game.enemies.some((enemy) => {
    if (!enemy.alive || Math.abs((enemy.y + enemy.h) - (player.y + player.h)) >= 70) return false
    const gapAhead = enemy.x - (player.x + player.w)
    const gapBehind = player.x - (enemy.x + enemy.w)
    return (gapAhead >= -18 && gapAhead < 130) || (gapBehind >= 0 && gapBehind < 65)
  })
  const nearResourcePickup = resourceTarget && Math.abs(resourceTarget.x - playerCenterX) < 42
  const projectileAhead = (game.enemyShots || []).some((shot) => {
    const dx = shot.x - playerCenterX
    return dx > -15 && dx < 125 && Math.abs(shot.y - playerCenterY) < 65
  })
  const doorApproach = game.hammer.collected && player.x > WORLD_WIDTH - 250 && player.x < WORLD_WIDTH - 130
  if (player.onGround && (pipeAhead || jumpGap || fireballAhead || projectileAhead || enemyAhead || nearbyEnemy || nearResourcePickup || doorApproach)) controls.add(' ')
  if (game.hammer.collected && player.x > WORLD_WIDTH - 210 && player.y > 300 && player.y < 430) controls.add('enter')
  return controls
}

function updateGame(game, keys, dt, now, onHud, onScore, onWin, onDoorEnter, onCoinCollected, onGameOver, autoPlay = false) {
  const controls = autoPlay ? getAutoPlayControls(game) : keys
  const p = game.player
  const previousPlayerBottom = p.y + p.h
  const previousPlayerVy = p.vy
  const autoTarget = autoPlay ? game.enemies.find((enemy) => enemy.alive && enemy.id === game.autoTargetId) : null
  if (p.skateboardTimer > 0) p.skateboardTimer = Math.max(0, p.skateboardTimer - dt * 16.67)
  // Keep HUD/gameplay state numeric even if a malformed level or stale game state slips through.
  if (!Number.isFinite(game.ammo)) game.ammo = getStartingAmmo(game.level)
  const levelPlatforms = getPlatforms(game.level)
  if (game.level === 6) game.lavaTop = Math.max(475, game.lavaTop - 0.035 * dt)
  if (game.fireballDelay > 0) game.fireballDelay = Math.max(0, game.fireballDelay - dt * 16.67)
  game.time += dt
  const left = controls.has('a') || controls.has('arrowleft')
  const right = controls.has('d') || controls.has('arrowright')
  const climbUp = controls.has('w') || controls.has('arrowup')
  const climbDown = controls.has('s') || controls.has('arrowdown')
  const jump = climbUp || controls.has(' ')
  const keyboardShooting = controls.has('x') || controls.has('j')
  const mouseShooting = autoPlay ? Boolean(autoTarget && game.ammo > 0) : game.mouse.active && game.mouse.down
  const moveSpeed = p.skateboardTimer > 0 ? 5.6 : 3.25
  p.vx = left ? -moveSpeed : right ? moveSpeed : p.vx * (p.skateboardTimer > 0 ? 0.9 : 0.78)
  if (left) p.dir = -1
  if (right) p.dir = 1
  if (autoPlay && autoTarget) p.dir = autoTarget.x + autoTarget.w / 2 >= p.x + p.w / 2 ? 1 : -1
  else if (game.mouse.active) p.dir = game.mouse.x >= p.x + p.w / 2 ? 1 : -1

  // Grab a ladder when the player is lined up with it and presses up/down.
  // The small end-zone checks make it possible to step onto a ladder from either platform.
  const nearbyLadder = getLadders(game.level).find((ladder) => {
    const horizontal = p.x + p.w > ladder.x - 8 && p.x < ladder.x + 30 + 8
    const vertical = p.y + p.h > ladder.y && p.y < ladder.y + ladder.h
    const nearBottom = Math.abs((p.y + p.h) - (ladder.y + ladder.h)) < 10
    const nearTop = Math.abs(p.y - (ladder.y - p.h)) < 10
    return horizontal && (vertical || (climbUp && nearBottom) || (climbDown && nearTop))
  })
  if (!p.onLadder && nearbyLadder && (climbUp || climbDown) && !controls.has(' ')) {
    p.onLadder = nearbyLadder
    p.x = nearbyLadder.x
    p.vx = 0
    p.vy = 0
    p.onGround = false
  }

  if (p.onLadder) {
    const ladder = p.onLadder
    p.x = ladder.x
    p.vx = 0
    p.vy = 0
    p.onGround = false
    if (climbUp) p.y -= 3.35 * dt
    if (climbDown) p.y += 3.35 * dt
    const top = ladder.y - p.h
    const bottom = ladder.y + ladder.h - p.h
    if (p.y <= top) {
      p.y = top
      p.onLadder = null
      p.onGround = true
      p.coyote = 5
    } else if (p.y >= bottom) {
      p.y = bottom
      p.onLadder = null
      p.onGround = true
      p.coyote = 5
    }
    p.jumpLock = jump
  } else {
    if (jump && !p.jumpLock && (p.onGround || p.coyote > 0)) { p.vy = p.jumpStrength; p.onGround = false; p.coyote = 0 }
    p.jumpLock = jump
    p.vy += 0.52 * dt
    const oldX = p.x
    p.x += p.vx * dt
    p.x = Math.max(4, Math.min(WORLD_WIDTH - p.w - 4, p.x))
    const pipeObstacles = getPipeObstacles(game.level)
    for (const pipe of pipeObstacles) {
      const overlapsVertically = p.y < pipe.y + pipe.h && p.y + p.h > pipe.y
      if (!overlapsVertically || p.x + p.w <= pipe.x || p.x >= pipe.x + pipe.w) continue
      if (p.vx > 0 && oldX < pipe.x) p.x = pipe.x - p.w
      else if (p.vx < 0 && oldX + p.w > pipe.x + pipe.w) p.x = pipe.x + pipe.w
    }
    const oldBottom = p.y + p.h
    p.y += p.vy * dt
    p.onGround = false
    for (const platform of levelPlatforms) {
      if (p.vy >= 0 && oldBottom <= platform.y + 4 && p.y + p.h >= platform.y && p.x + p.w > platform.x && p.x < platform.x + platform.w) {
        p.y = platform.y - p.h; p.vy = 0; p.onGround = true
      }
    }
    for (const pipe of pipeObstacles) {
      if (p.vy >= 0 && oldBottom <= pipe.y + 4 && p.y + p.h >= pipe.y && p.x + p.w > pipe.x && p.x < pipe.x + pipe.w) {
        p.y = pipe.y - p.h; p.vy = 0; p.onGround = true
      }
    }
    if (!p.onGround) p.coyote = Math.max(0, p.coyote - dt); else p.coyote = 5
  }
  if ((keyboardShooting || mouseShooting) && game.ammo > 0 && now - game.lastShot > 210) {
    const startX = p.x + p.w / 2
    const startY = p.y + 22
    const targetX = autoTarget ? autoTarget.x + autoTarget.w / 2 : game.mouse.active ? game.mouse.x : startX + p.dir * 100
    const targetY = autoTarget ? autoTarget.y + autoTarget.h / 2 : game.mouse.active ? game.mouse.y : startY
    const angle = Math.atan2(targetY - startY, targetX - startX)
    const barrelLength = 24
    const muzzleX = startX + Math.cos(angle) * barrelLength
    const muzzleY = startY + Math.sin(angle) * barrelLength
    // Start the projectile at the end of the barrel so it cannot appear to fire from the player's body.
    game.bullets.push({ x: muzzleX, y: muzzleY, vx: Math.cos(angle) * 8.5, vy: Math.sin(angle) * 8.5, angle, life: 75 })
    game.muzzle = { x: muzzleX, y: muzzleY, angle, life: 7 }
    game.ammo -= 1; game.lastShot = now
    onHud({ ammo: game.ammo })
  }
  if (game.level === 6 && !p.onLadder && p.y + p.h > 515) {
    damagePlayer(game, onHud, onGameOver)
    if (!game.gameOver) {
      p.x = Math.floor(p.x / CANVAS_WIDTH) * CANVAS_WIDTH + 20
      p.y = 500 - p.h
      p.vy = 0
      p.onGround = true
    }
  } else if (game.level === 2 && !p.onLadder && p.y > 560) {
    damagePlayer(game, onHud, onGameOver)
    if (!game.gameOver) {
      const segment = Math.floor(p.x / CANVAS_WIDTH)
      const checkpoint = levelPlatforms.find((platform) => platform.x === segment * CANVAS_WIDTH)
      p.x = (checkpoint?.x ?? 0) + 20
      p.y = (checkpoint?.y ?? 420) - p.h
      p.vy = 0
      p.onGround = true
    }
  } else if (!p.onLadder && p.y > 560) damagePlayer(game, onHud, onGameOver)
  if (p.invuln > 0) p.invuln -= dt * 16.67

  for (const fireball of game.fireballs) {
    if (game.fireballDelay > 0) break
    fireball.y = 478
    fireball.x -= fireball.speed * dt
    fireball.angle -= (fireball.speed / fireball.radius) * dt
    if (fireball.x < -fireball.radius * 2) fireball.x = WORLD_WIDTH + 45 + (fireball.id % 4) * 120
    const fireballHitbox = { x: fireball.x - fireball.radius, y: fireball.y - fireball.radius, w: fireball.radius * 2, h: fireball.radius * 2 }
    if (rectsOverlap(p, fireballHitbox)) {
      game.sparks.push({ x: fireball.x, y: fireball.y, life: 10 })
      damagePlayer(game, onHud, onGameOver)
    }
  }

  for (const plant of game.pipePlants || []) {
    if (plant.stunTimer > 0) {
      plant.stunTimer = Math.max(0, plant.stunTimer - dt * 16.67)
      plant.exposure = 0
      continue
    }
    const cycle = (game.time * 16.67 + plant.phase) % 5200
    if (cycle < 1300) plant.exposure = 0
    else if (cycle < 1800) plant.exposure = (cycle - 1300) / 500
    else if (cycle < 3000) plant.exposure = 1
    else if (cycle < 3500) plant.exposure = 1 - (cycle - 3000) / 500
    else plant.exposure = 0
    if (plant.exposure > 0.72) {
      const plantHitbox = { x: plant.x - 15, y: plant.pipeTop - 42 * plant.exposure, w: 30, h: 42 * plant.exposure + 10 }
      if (rectsOverlap(p, plantHitbox) && p.invuln <= 0) {
        game.sparks.push({ x: plant.x, y: plant.pipeTop - 20, life: 12 })
        damagePlayer(game, onHud, onGameOver)
      }
    }
  }

  for (const bird of game.birds || []) {
    if (!bird.alive) continue
    const previousX = bird.x
    bird.x += bird.dir * bird.speed * dt
    if (bird.hasEgg && !bird.eggDropped && ((bird.dir < 0 && previousX >= bird.eggDropX && bird.x <= bird.eggDropX) || (bird.dir > 0 && previousX <= bird.eggDropX && bird.x >= bird.eggDropX))) {
      dropBirdEgg(game, bird)
    }
    if (bird.dir < 0 && bird.x < bird.minX) bird.x = bird.maxX
    if (bird.dir > 0 && bird.x > bird.maxX) bird.x = bird.minX
    const birdHitbox = { x: bird.x - 12, y: bird.y - 7, w: 24, h: 15 }
    if (rectsOverlap(p, birdHitbox) && p.invuln <= 0) {
      game.sparks.push({ x: bird.x, y: bird.y, life: 12 })
      damagePlayer(game, onHud, onGameOver)
    }
  }

  for (const egg of game.eggs || []) {
    if (egg.collected) continue
    if (egg.falling) {
      const oldEggBottom = egg.y + 15
      egg.vy += 0.32 * dt
      egg.y += egg.vy * dt
      for (const platform of levelPlatforms) {
        if (platform.y < 480) continue
        if (egg.vy >= 0 && oldEggBottom <= platform.y + 2 && egg.y + 15 >= platform.y && egg.x >= platform.x - 12 && egg.x <= platform.x + platform.w + 12) {
          egg.y = platform.y - 15
          egg.vy = 0
          egg.falling = false
          break
        }
      }
    }
    if (rectsOverlap(p, { x: egg.x - 14, y: egg.y - 17, w: 28, h: 34 })) {
      egg.collected = true
      p.skateboardTimer = 10000
      game.score += 50
      game.sparks.push({ x: egg.x, y: egg.y, life: 20, coin: true })
      onScore(game.score)
    }
  }

  for (const broccoli of game.broccoli || []) {
    if (broccoli.collected) continue
    const broccoliHitbox = { x: broccoli.x - 17, y: broccoli.baseY - 38, w: 34, h: 38 }
    if (rectsOverlap(p, broccoliHitbox)) {
      broccoli.collected = true
      if (!p.grown) {
        p.grown = true
        p.w = 33
        p.h = 47
        p.y -= 4
      }
      game.score += 50
      game.sparks.push({ x: broccoli.x, y: broccoli.baseY - 20, life: 20, coin: true })
      onScore(game.score)
    }
  }

  for (const pickup of game.ammoPickups || []) {
    const pickupHitbox = { x: pickup.x - 16, y: pickup.y - 13, w: 32, h: 26 }
    if (!pickup.collected && game.ammo < game.maxAmmo && rectsOverlap(p, pickupHitbox)) {
      pickup.collected = true
      game.ammo += Number.isFinite(pickup.amount) ? pickup.amount : 0
      game.score += 25
      game.sparks.push({ x: pickup.x, y: pickup.y, life: 18, coin: true })
      onScore(game.score)
      onHud({ ammo: game.ammo })
    }
  }

  for (const pickup of game.healthPickups || []) {
    const pickupHitbox = { x: pickup.x - 16, y: pickup.y - 13, w: 32, h: 26 }
    if (!pickup.collected && game.hearts < game.maxHearts && rectsOverlap(p, pickupHitbox)) {
      pickup.collected = true
      game.hearts += 1
      game.score += 25
      game.sparks.push({ x: pickup.x, y: pickup.y, life: 18, coin: true })
      onScore(game.score)
      onHud({ hearts: game.hearts })
    }
  }

  for (const coin of game.coins) {
    const coinHitbox = { x: coin.x - 10, y: coin.y - 10, w: 20, h: 20 }
    if (!coin.collected && rectsOverlap(p, coinHitbox)) {
      coin.collected = true
      game.coinsCollected += 1
      game.score += 50
      game.sparks.push({ x: coin.x, y: coin.y, life: 18, coin: true })
      onScore(game.score)
      onHud({ coins: game.coinsCollected })
      onCoinCollected()
    }
  }

  for (const bullet of game.bullets) { bullet.x += bullet.vx * dt; bullet.y += bullet.vy * dt; bullet.life -= dt * 1.2 }
  game.bullets = game.bullets.filter(b => b.life > 0 && b.x > -20 && b.x < WORLD_WIDTH + 20)
  if (game.muzzle) {
    game.muzzle.life -= dt
    if (game.muzzle.life <= 0) game.muzzle = null
  }
  for (const plant of game.pipePlants || []) {
    if (plant.exposure < 0.45 || plant.stunTimer > 0) continue
    const plantHitbox = { x: plant.x - 17, y: plant.pipeTop - 46 * plant.exposure, w: 34, h: 48 * plant.exposure }
    for (const bullet of game.bullets) {
      if (bullet.life > 0 && bullet.x > plantHitbox.x && bullet.x < plantHitbox.x + plantHitbox.w && bullet.y > plantHitbox.y && bullet.y < plantHitbox.y + plantHitbox.h) {
        bullet.life = 0
        plant.stunTimer = 4000
        plant.exposure = 0
        game.score += 40
        game.sparks.push({ x: plant.x, y: plant.pipeTop - 24, life: 14 })
        onScore(game.score)
        break
      }
    }
  }
  for (const bird of game.birds || []) {
    if (!bird.alive) continue
    for (const bullet of game.bullets) {
      if (bullet.life > 0 && bullet.x > bird.x - 20 && bullet.x < bird.x + 20 && bullet.y > bird.y - 16 && bullet.y < bird.y + 8) {
        bullet.life = 0
        dropBirdEgg(game, bird)
        bird.alive = false
        game.score += 75
        game.sparks.push({ x: bird.x, y: bird.y, life: 14 })
        onScore(game.score)
        break
      }
    }
  }
  // Snapshot enemy positions before steering so separation stays stable regardless of update order.
  const enemyPositions = game.enemies.map((enemy) => ({ x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2, alive: enemy.alive }))
  for (const [enemyIndex, enemy] of game.enemies.entries()) {
    if (!enemy.alive) continue
    if (enemy.attackFlash > 0) enemy.attackFlash -= dt
    if (game.level >= 6 && enemy.type === 'guardian') {
      enemy.shotTimer -= dt * 16.67
      const targetDistance = p.x - enemy.x
      if (enemy.shotTimer <= 0 && Math.abs(targetDistance) < 420 && Math.abs(p.y - enemy.y) < 230) {
        const startX = enemy.x + enemy.w / 2
        const startY = enemy.y + 18
        const angle = Math.atan2((p.y + p.h / 2) - startY, (p.x + p.w / 2) - startX)
        const shotSpeed = 3.4 + Math.min(1.1, (game.level - 6) * 0.06)
        game.enemyShots.push({ x: startX, y: startY, vx: Math.cos(angle) * shotSpeed, vy: Math.sin(angle) * shotSpeed, life: 180, angle })
        enemy.shotTimer = Math.max(850, 1800 - (game.level - 6) * 35)
        enemy.attackFlash = 9
      }
    }
    const distance = (p.x + p.w / 2) - (enemy.x + enemy.w / 2)
    const playerIsBelow = p.y > enemy.y + 45 && Math.abs(distance) < 520
    if (enemy.type === 'tortoise' && playerIsBelow) enemy.descending = true

    // Give each enemy a readable engagement range instead of making every type
    // pile onto the player from the same distance.
    const sameLevel = Math.abs(p.y - enemy.y) < 90
    const aggroRange = enemy.type === 'crab' ? 300 : enemy.type === 'tortoise' ? 190 : game.level >= 6 ? 360 : 230
    const engaging = enemy.descending || (sameLevel && Math.abs(distance) < aggroRange)
    const patrolMin = enemy.patrolMin ?? 4
    const patrolMax = enemy.patrolMax ?? 930
    if (engaging) {
      enemy.dir = distance >= 0 ? 1 : -1
    } else if (enemy.x <= patrolMin) {
      enemy.x = patrolMin
      enemy.dir = 1
    } else if (enemy.x >= patrolMax) {
      enemy.x = patrolMax
      enemy.dir = -1
    }

    // Soft separation on a shared floor prevents enemies from overlapping or
    // moving as a single clump, while still allowing them to regroup naturally.
    let separation = 0
    for (let otherIndex = 0; otherIndex < enemyPositions.length; otherIndex++) {
      if (otherIndex === enemyIndex || !enemyPositions[otherIndex].alive) continue
      const other = enemyPositions[otherIndex]
      const centerX = enemy.x + enemy.w / 2
      const centerY = enemy.y + enemy.h / 2
      const horizontalGap = centerX - other.x
      const gap = Math.abs(horizontalGap)
      if (Math.abs(centerY - other.y) < 30 && gap < 56) {
        const side = horizontalGap === 0 ? (enemyIndex < otherIndex ? -1 : 1) : Math.sign(horizontalGap)
        separation += side * (1 - gap / 56) * 1.8
      }
    }

    enemy.vy += 0.52 * dt
    const patrolSpeed = engaging ? (enemy.speed || 0.7) : 0.45
    enemy.x += (enemy.dir * patrolSpeed + separation) * dt
    if (enemy.descending) {
      enemy.x = Math.max(4, Math.min(WORLD_WIDTH - enemy.w - 4, enemy.x))
    } else if (enemy.x <= patrolMin) {
      enemy.x = patrolMin
      if (!engaging) enemy.dir = 1
    } else if (enemy.x >= patrolMax) {
      enemy.x = patrolMax
      if (!engaging) enemy.dir = -1
    }
    const oldEnemyBottom = enemy.y + enemy.h
    enemy.y += enemy.vy * dt
    for (const platform of levelPlatforms) {
      if (enemy.vy >= 0 && oldEnemyBottom <= platform.y + 4 && enemy.y + enemy.h >= platform.y && enemy.x + enemy.w > platform.x && enemy.x < platform.x + platform.w) { enemy.y = platform.y - enemy.h; enemy.vy = 0 }
    }
    if (enemy.y > 560) enemy.alive = false
    if (rectsOverlap(p, enemy)) {
      const stompedGoomba = enemy.type === 'goomba'
        && (p.vy > 0 || previousPlayerVy > 0)
        && previousPlayerBottom <= enemy.y + 10
        && p.y + p.h >= enemy.y
        && p.x + p.w > enemy.x + 5
        && p.x < enemy.x + enemy.w - 5
      if (stompedGoomba) {
        enemy.alive = false
        p.y = enemy.y - p.h
        p.vy = -7.8
        p.onGround = false
        p.coyote = 0
        game.kills += 1
        game.score += 125
        game.sparks.push({ x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2, life: 16, coin: true })
        onScore(game.score)
        onHud({ kills: game.kills })
      } else if (p.invuln <= 0) {
        damagePlayer(game, onHud, onGameOver)
      }
    }
    for (const bullet of game.bullets) {
      if (enemy.alive && bullet.life > 0 && bullet.x > enemy.x - 5 && bullet.x < enemy.x + enemy.w + 5 && bullet.y > enemy.y && bullet.y < enemy.y + enemy.h) {
        bullet.life = 0; enemy.hp -= 1
        game.sparks.push({ x: bullet.x, y: bullet.y, life: 12 })
        if (enemy.hp <= 0) {
          enemy.alive = false; game.kills += 1; game.score += 125
          onScore(game.score); onHud({ kills: game.kills })
        }
      }
    }
  }

  for (const shot of game.enemyShots || []) {
    shot.x += shot.vx * dt
    shot.y += shot.vy * dt
    shot.life -= dt
    if (rectsOverlap(p, { x: shot.x - 7, y: shot.y - 7, w: 14, h: 14 })) {
      shot.life = 0
      game.sparks.push({ x: shot.x, y: shot.y, life: 12 })
      damagePlayer(game, onHud, onGameOver)
    }
  }
  game.enemyShots = (game.enemyShots || []).filter((shot) => shot.life > 0 && shot.x > -30 && shot.x < WORLD_WIDTH + 30 && shot.y > 70 && shot.y < CANVAS_HEIGHT + 30)

  if (!game.hammer.collected) {
    const hammerHitbox = { x: game.hammer.x - 16, y: game.hammer.y - 15, w: 32, h: 30 }
    if (rectsOverlap(p, hammerHitbox)) {
      game.hammer.collected = true
      game.score += 100
      game.sparks.push({ x: game.hammer.x, y: game.hammer.y, life: 22, coin: true })
      onScore(game.score)
    }
  }
  const nearSeal = p.x > WORLD_WIDTH - 210 && p.y > 300 && p.y < 430
  const interacting = controls.has('arrowup') || controls.has('w') || controls.has('enter') || (game.mouse.down && game.mouse.x > WORLD_WIDTH - 180 && game.mouse.y > 300)
  if (!interacting) game.exitInteractLock = false
  if (game.hammer.collected && !game.stoneBroken && !game.doorTriggered && nearSeal && interacting && !game.exitInteractLock) {
    game.stoneBroken = true
    game.exitInteractLock = true
    game.score += 50
    game.sparks.push({ x: WORLD_WIDTH - 110, y: 380, life: 30 })
    onScore(game.score)
    onWin(game.level)
  } else if (game.stoneBroken && !game.doorTriggered && nearSeal && interacting && !game.exitInteractLock) {
    game.doorTriggered = true
    onDoorEnter(game.level)
  }
  game.sparks = game.sparks.filter(s => (s.life -= dt) > 0)
  game.cameraX = Math.max(0, Math.min(WORLD_WIDTH - CANVAS_WIDTH, p.x + p.w / 2 - CANVAS_WIDTH / 2))
  if (game.mouse.active) game.mouse.x = game.mouse.screenX + game.cameraX
}

function damagePlayer(game, onHud, onGameOver) {
  const p = game.player
  if (p.invuln > 0 || game.gameOver) return
  if (p.grown) {
    p.grown = false
    p.w = 30
    p.h = 43
    p.y += 4
  }
  p.invuln = 130
  p.vy = -7
  p.x -= p.dir * 30
  if (p.shieldCharges > 0) {
    p.shieldCharges -= 1
    game.sparks.push({ x: p.x + 15, y: p.y + 20, life: 16 })
    return
  }
  game.hearts -= 1
  onHud({ hearts: game.hearts })
  if (game.hearts <= 0) {
    game.gameOver = true
    onGameOver()
  }
}

function drawGame(ctx, game, now, dress) {
  const sunnyTheme = game.level >= 1 && game.level <= 5
  const forestTheme = game.level >= 7
  if (forestTheme) drawForestBackground(ctx, now)
  else drawBackground(ctx, now, game.cameraX, game.level)
  if (game.level === 6) drawVolcanicFloor(ctx, now, game.lavaTop)

  ctx.save()
  ctx.translate(-game.cameraX, 0)
  if (game.level === 2) drawRiverWater(ctx, now)
  if (forestTheme) drawForestDetails(ctx)
  else if (sunnyTheme) drawSunnyDetails(ctx)
  else drawCaveDetails(ctx)
  const levelPlatforms = getPlatforms(game.level)
  const platformTheme = forestTheme ? 'forest' : sunnyTheme ? 'sunny' : 'cave'
  for (const platform of levelPlatforms) drawPlatform(ctx, platform, platformTheme)
  for (const broccoli of game.broccoli || []) drawBroccoli(ctx, broccoli, now)
  for (const plant of game.pipePlants || []) drawPipePlant(ctx, plant, now)
  if (game.fireballDelay <= 0) {
    for (const fireball of game.fireballs) drawFireball(ctx, fireball, now)
  }
  for (const bird of game.birds || []) if (bird.alive) drawFlyingBird(ctx, bird, now)
  for (const egg of game.eggs || []) drawEgg(ctx, egg)
  if (game.ammo < game.maxAmmo) {
    for (const pickup of game.ammoPickups || []) drawAmmoPickup(ctx, pickup, now)
  }
  if (game.hearts < game.maxHearts) {
    for (const pickup of game.healthPickups || []) drawHealthPickup(ctx, pickup, now)
  }
  for (const coin of game.coins) drawCoin(ctx, coin, now)
  drawHammer(ctx, game.hammer, now, true)
  drawDoor(ctx, game.stoneBroken, game.hammer.collected)
  for (const spark of game.sparks) {
    const size = spark.coin ? 5 : 4
    ctx.fillStyle = spark.coin ? '#eac25b' : '#ffdc77'
    ctx.fillRect(spark.x - size, spark.y - size, size * 2, size * 2)
    ctx.fillStyle = '#fff4bc'
    ctx.fillRect(spark.x - 1, spark.y - (spark.coin ? 10 : 8), 3, spark.coin ? 20 : 16)
  }
  for (const bullet of game.bullets) {
    ctx.save()
    ctx.translate(bullet.x, bullet.y)
    ctx.rotate(bullet.angle || 0)
    ctx.fillStyle = '#ffdc77'; ctx.fillRect(0, -2, 10, 4)
    ctx.fillStyle = '#fff4b6'; ctx.fillRect(7, -1, 4, 2)
    ctx.restore()
  }
  for (const shot of game.enemyShots || []) {
    ctx.save()
    ctx.translate(shot.x, shot.y)
    ctx.rotate(shot.angle || 0)
    ctx.globalAlpha = 0.3
    ctx.fillStyle = '#e56c61'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = '#d94e58'; ctx.fillRect(-6, -5, 12, 10)
    ctx.fillStyle = '#ffe08a'; ctx.fillRect(-3, -3, 6, 6)
    ctx.restore()
  }
  for (const enemy of game.enemies) drawEnemy(ctx, enemy, now)
  drawPlayer(ctx, game.player, now, game.mouse.active ? game.mouse : null, dress)
  if (game.muzzle) {
    ctx.save()
    ctx.translate(game.muzzle.x, game.muzzle.y)
    ctx.rotate(game.muzzle.angle)
    ctx.globalAlpha = Math.min(1, game.muzzle.life / 3)
    ctx.fillStyle = '#fff0a2'; ctx.fillRect(0, -4, 12, 8)
    ctx.fillStyle = '#e9a84f'; ctx.fillRect(8, -7, 9, 14)
    ctx.restore()
  }
  drawCrosshair(ctx, game.mouse)
  ctx.restore()

  if (game.level === 6) {
    drawText(ctx, 'LAVA RISES // REACH THE EXIT', 35, 95, 10, '#ffcf6a')
    ctx.fillStyle = '#3a2630'; ctx.fillRect(35, 106, 150, 5)
    ctx.fillStyle = '#e15d32'
    ctx.fillRect(35, 106, 150 * Math.max(0, Math.min(1, (505 - game.lavaTop) / 30)), 5)
  }
  drawCanvasHud(ctx, { ammo: game.ammo, maxAmmo: game.maxAmmo, hearts: game.hearts, maxHearts: game.maxHearts })
}

function LandingPage({ onStart }) {
  return (
    <main className="landing-page">
      <div className="landing-noise" />
      <header className="landing-header">
        <a className="brand" href="#landing" aria-label="Temple of Boom landing page">
          <span className="brand-mark">✦</span><span>TEMPLE <em>OF</em><br />BOOM</span>
        </a>
        <span className="landing-status"><span className="live-dot" /> ORIGINAL PIXEL ADVENTURE</span>
      </header>
      <section className="landing-hero" id="landing">
        <div className="landing-copy">
          <p className="landing-eyebrow">ANCIENT RUINS // SOLO MISSION</p>
          <h1>THE TEMPLE<br /><strong>IS AWAKE.</strong></h1>
          <p className="landing-description">A pixel platform shooter built for the brave.<br />Descend into the ruins, face the guardians,<br />and make your way to the final tomb.</p>
          <button className="landing-cta" onClick={onStart}>START ADVENTURE <span>→</span></button>
          <p className="landing-hint">NO ACCOUNT REQUIRED <b>•</b> PLAY IN YOUR BROWSER</p>
        </div>
        <div className="landing-art" aria-hidden="true">
          <div className="landing-moon" />
          <div className="landing-stars"><i /><i /><i /><i /><i /></div>
          <div className="landing-mountain landing-mountain-back" />
          <div className="landing-mountain landing-mountain-front" />
          <div className="landing-gate">
            <span className="gate-roof" /><span className="gate-pillar gate-pillar-left" /><span className="gate-pillar gate-pillar-right" />
            <span className="gate-opening"><b>✦</b></span>
          </div>
          <div className="landing-art-label"><span>01</span><b>THE DESCENT<br />BEGINS</b><small>MOVE · AIM · SURVIVE</small></div>
        </div>
      </section>
      <footer className="landing-footer"><span>© 2024 TEMPLE OF BOOM</span><span>25 CAVE RUNS <i>✦</i> ONE WAY OUT</span></footer>
    </main>
  )
}

function HomeScreen({ onStart, onAutoPlay, onLevels, onShop, onHelp, unlockedLevel }) {
  return (
    <div className="game-overlay home-overlay">
      <div className="home-content">
        <div className="home-kicker"><span className="live-dot" /> ORIGINAL PIXEL BLAST // EST. 2024</div>
        <h2>TEMPLE<br /><strong>OF BOOM</strong></h2>
        <p>Descend into the ruins. Defeat the guardians.<br />Find the door before the temple finds you.</p>
        <div className="home-actions home-menu-actions">
          <button className="primary-cta" onClick={onStart}>{unlockedLevel > 1 ? `CONTINUE LEVEL ${String(unlockedLevel).padStart(2, '0')}` : 'START GAME'} <span>→</span></button>
          <button className="home-secondary" onClick={onLevels}>LEVELS <span>↗</span></button>
          <button className="home-secondary auto-play-home" onClick={() => onAutoPlay()}>AUTO PLAY LEVEL {String(unlockedLevel).padStart(2, '0')} <span>▶</span></button>
          <button className="home-secondary" onClick={onShop}>SHOP <span>↗</span></button>
          <button className="home-secondary home-help-button" onClick={onHelp}>HELP <span>?</span></button>
        </div>
      </div>
    </div>
  )
}

function HelpScreen({ onBack }) {
  return (
    <div className="game-overlay help-overlay">
      <div className="help-panel">
        <button className="map-exit" onClick={onBack}>← BACK</button>
        <div className="overlay-kicker">FIELD GUIDE // CONTROLS</div>
        <h2>HOW TO <strong>PLAY</strong></h2>
        <p className="help-intro">Clear the guardians, collect the coins, and reach the cave exit.</p>
        <div className="help-list">
          <div className="help-row"><b>MOVE</b><span><kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd></span></div>
          <div className="help-row"><b>JUMP / CLIMB</b><span><kbd>W</kbd><kbd>↑</kbd> or <kbd>SPACE</kbd></span></div>
          <div className="help-row"><b>AIM</b><span>Move the mouse</span></div>
          <div className="help-row"><b>FIRE</b><span><kbd>CLICK</kbd> or hold <kbd>X</kbd></span></div>
          <div className="help-row"><b>GOOMBA</b><span>Jump on it from above to defeat it; touching its side costs a heart</span></div>
          <div className="help-row"><b>BIRDS</b><span>Shoot the coral birds or dodge them; contact costs one heart</span></div>
          <div className="help-row"><b>SKATEBOARD</b><span>Touch a bird's dropped egg for a 10-second speed boost</span></div>
          <div className="help-row"><b>GROWTH PILLAR</b><span>Touch it to grow taller for 10 seconds</span></div>
          <div className="help-row"><b>HAMMER</b><span>Reach the far end, collect the hammer, press Enter to break the seal</span></div>
          <div className="help-row"><b>GUARDIAN SHOTS</b><span>Dodge them from level 06 onward</span></div>
          <div className="help-row"><b>SHRINE</b><span>Spend run coins between levels for ammo, a heart, or a ward</span></div>
          <div className="help-row"><b>PAUSE</b><span>Press <kbd>P</kbd></span></div>
        </div>
        <button className="primary-cta" onClick={onBack}>GOT IT <span>→</span></button>
      </div>
    </div>
  )
}

function ShopScreen({ onBack, coinWallet, dress }) {
  const outfitUnlocked = coinWallet >= OUTFIT_COST
  return (
    <div className="game-overlay shop-overlay">
      <div className="shop-panel">
        <div className="overlay-kicker">TEMPLE MARKET // LOADOUT</div>
        <h2>THE <strong>SHOP</strong></h2>
        <p className="shop-intro">Collect {OUTFIT_COST} coins to unlock the Golden Raider dress. The outfit equips automatically when you reach the goal.</p>
        <div className="shop-wallet"><span>COIN WALLET</span><strong>{coinWallet}/{OUTFIT_COST}</strong></div>
        <div className="shop-grid">
          <div className="shop-item"><span className="shop-item-icon">✦</span><div><b>GOLDEN CHARM</b><small>STARTING RELIC</small></div><em>OWNED</em></div>
          <div className={`shop-item ${outfitUnlocked ? '' : 'shop-item-locked'}`}><span className="shop-item-icon">♛</span><div><b>GOLDEN RAIDER DRESS</b><small>NEW OUTFIT // 100 COINS</small></div><em>{dress === 'golden' ? 'EQUIPPED' : `${coinWallet}/${OUTFIT_COST}`}</em></div>
          <div className="shop-item shop-item-locked"><span className="shop-item-icon">◆</span><div><b>HUNTER'S MARK</b><small>INCREASED DAMAGE</small></div><em>LOCKED</em></div>
          <div className="shop-item shop-item-locked"><span className="shop-item-icon">◈</span><div><b>RELIC OF LIFE</b><small>EXTRA HEART</small></div><em>LOCKED</em></div>
        </div>
        <button className="primary-cta" onClick={onBack}>BACK TO HOME <span>←</span></button>
        <div className="map-hint">COLLECT COINS IN THE CAVES TO UPGRADE YOUR OUTFIT</div>
      </div>
    </div>
  )
}

function ShrineScreen({ nextLevel, coins, purchased, onBuy, onContinue, autoPlay, onToggleAutoPlay }) {
  return (
    <div className="game-overlay shrine-overlay">
      <section className="shrine-panel">
        <div className="overlay-kicker">CAVE SHRINE // REST POINT</div>
        <h2>PREPARE FOR <strong>LEVEL {String(nextLevel).padStart(2, '0')}</strong></h2>
        <p className="shop-intro">Spend coins from this run on one-use help for the next cave. Your permanent outfit bank stays untouched.</p>
        <div className="shop-wallet"><span>RUN COINS</span><strong>{coins}</strong></div>
        <div className="auto-mode-row"><span>{autoPlay ? 'AUTO PILOT WILL CONTINUE' : 'AUTO PILOT IS OFF'}</span><button onClick={onToggleAutoPlay}>{autoPlay ? 'TURN OFF' : 'TURN ON'}</button></div>
        <div className="shrine-grid">
          {SHRINE_OFFERS.map((offer) => {
            const isPurchased = Boolean(purchased[offer.id])
            const canAfford = coins >= offer.cost
            return (
              <div className={`shop-item ${isPurchased ? 'shrine-item-purchased' : ''}`} key={offer.id}>
                <span className="shop-item-icon">{offer.icon}</span>
                <div><b>{offer.title}</b><small>{offer.detail} · {offer.cost} COINS</small></div>
                <button className="shrine-buy" onClick={() => onBuy(offer)} disabled={isPurchased || !canAfford}>
                  {isPurchased ? 'TAKEN' : canAfford ? 'BUY' : 'NEED COINS'}
                </button>
              </div>
            )
          })}
        </div>
        <button className="primary-cta" onClick={onContinue}>ENTER NEXT CAVE <span>→</span></button>
        <div className="map-hint">UNSPENT RUN COINS DO NOT CARRY TO THE NEXT SHRINE</div>
      </section>
    </div>
  )
}

function LevelMap({ onStart, onAutoPlay, onBack, unlockedLevel, levelStars }) {
  const [selectedLevel, setSelectedLevel] = useState(1)
  const unlockedLimit = Math.min(unlockedLevel, MAX_LEVEL)

  useEffect(() => {
    setSelectedLevel((current) => Math.min(current, MAX_LEVEL))
  }, [unlockedLevel])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'ArrowLeft') setSelectedLevel((current) => Math.max(1, current - 1))
      if (event.key === 'ArrowRight') setSelectedLevel((current) => Math.min(MAX_LEVEL, current + 1))
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const changeChamber = (direction) => {
    setSelectedLevel((current) => Math.max(1, Math.min(MAX_LEVEL, current + direction)))
  }
  const selectedNumber = String(selectedLevel).padStart(2, '0')
  const isFinalChamber = selectedLevel === MAX_LEVEL
  const isUnlocked = selectedLevel <= unlockedLimit
  const performanceStars = levelStars[selectedLevel] || 0
  const isCleared = Boolean(performanceStars) || selectedLevel < unlockedLevel

  return (
    <div className="game-overlay map-overlay">
      <div className="map-panel map-carousel-panel">
        <button className="map-exit" onClick={onBack}>← BACK</button>
        <h2>LEVEL <strong>MAP</strong></h2>
        <div className="map-carousel" aria-label="Temple level map">
          <button
            className="map-arrow map-arrow-prev"
            onClick={() => changeChamber(-1)}
            disabled={selectedLevel === 1}
            aria-label="Previous cave"
          >‹</button>
          <article className={`map-slide-card ${isFinalChamber ? 'map-slide-final' : ''} ${isUnlocked ? '' : 'map-slide-locked'}`} aria-live="polite">
            <div className="map-slide-content">
              <div className="map-slide-heading"><span>CAVE {selectedNumber}</span><em>{isCleared ? 'CLEARED' : isUnlocked ? 'UNLOCKED' : 'LOCKED'}</em></div>
              <div className="map-slide-number">{selectedNumber}</div>
              <div className="map-slide-title">{getLevelName(selectedLevel)}</div>
              <div className="map-performance" aria-label={`Performance: ${performanceStars} out of 3 stars`}>
                <span>PERFORMANCE</span>
                <div className="map-stars" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <b className={index < performanceStars ? 'earned' : 'empty'} key={index}>★</b>)}</div>
              </div>
              <button className="primary-cta" onClick={() => isUnlocked && onStart(selectedLevel)} disabled={!isUnlocked}>{isUnlocked ? 'ENTER CAVE' : 'CAVE LOCKED'} <span>{isUnlocked ? '→' : '×'}</span></button>
              <button className="map-autoplay-button" onClick={() => isUnlocked && onAutoPlay(selectedLevel)} disabled={!isUnlocked}>{isUnlocked ? 'AUTO PLAY THIS CAVE' : 'AUTO PLAY LOCKED'}</button>
            </div>
          </article>
          <button
            className="map-arrow map-arrow-next"
            onClick={() => changeChamber(1)}
            disabled={selectedLevel === MAX_LEVEL}
            aria-label="Next cave"
          >›</button>
        </div>
        <div className="map-carousel-footer"><span>CAVE {selectedNumber} / {String(MAX_LEVEL).padStart(2, '0')}</span><span className="map-slide-dots" aria-hidden="true">{Array.from({ length: MAX_LEVEL }, (_, index) => <i className={index + 1 === selectedLevel ? 'active' : ''} key={index} />)}</span></div>
      </div>
    </div>
  )
}

function App() {
  const [running, setRunning] = useState(false)
  const [autoPlay, setAutoPlay] = useState(false)
  const [showLanding, setShowLanding] = useState(true)
  const [showHome, setShowHome] = useState(true)
  const [showMap, setShowMap] = useState(false)
  const [showShop, setShowShop] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showShrine, setShowShrine] = useState(false)
  const [shrineNextLevel, setShrineNextLevel] = useState(2)
  const [shrinePurchased, setShrinePurchased] = useState({})
  const [shrineBonus, setShrineBonus] = useState(EMPTY_LEVEL_BONUS)
  const [levelBonus, setLevelBonus] = useState(EMPTY_LEVEL_BONUS)
  const [level, setLevel] = useState(1)
  const [unlockedLevel, setUnlockedLevel] = useState(() => {
    const savedLevel = Number(window.localStorage.getItem('temple-unlocked-level') || 1)
    return Number.isInteger(savedLevel) ? Math.min(MAX_LEVEL, Math.max(1, savedLevel)) : 1
  })
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [hud, setHud] = useState(initialHud)
  const [doorOpen, setDoorOpen] = useState(false)
  const [won, setWon] = useState(false)
  const [gameOver, setGameOver] = useState(false)
  const levelAttemptsRef = useRef({})
  const [levelStars, setLevelStars] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem('temple-level-stars') || '{}') || {}
    } catch {
      return {}
    }
  })
  const [coinWallet, setCoinWallet] = useState(() => Number(window.localStorage.getItem('temple-coin-wallet') || 0))
  const [dress, setDress] = useState(() => window.localStorage.getItem('temple-player-dress') || 'explorer')

  const handleHud = useCallback((change) => setHud((current) => ({ ...current, ...change })), [])
  const handleScore = useCallback((score) => setHud((current) => ({ ...current, score })), [])
  const handleCoinCollected = useCallback(() => {
    setCoinWallet((current) => Math.min(OUTFIT_COST, current + 1))
  }, [])
  const handleGameOver = useCallback(() => {
    setWon(false)
    setGameOver(true)
    setRunning(false)
  }, [])

  useEffect(() => {
    if (coinWallet >= OUTFIT_COST && dress !== 'golden') setDress('golden')
  }, [coinWallet, dress])

  useEffect(() => {
    window.localStorage.setItem('temple-coin-wallet', String(coinWallet))
    window.localStorage.setItem('temple-player-dress', dress)
  }, [coinWallet, dress])

  useEffect(() => {
    window.localStorage.setItem('temple-unlocked-level', String(unlockedLevel))
    window.localStorage.setItem('temple-level-stars', JSON.stringify(levelStars))
  }, [unlockedLevel, levelStars])

  useEffect(() => {
    const togglePause = (event) => {
      if (event.key.toLowerCase() === 'p' && running) {
        event.preventDefault()
        setPaused((current) => !current)
      }
    }
    window.addEventListener('keydown', togglePause)
    return () => window.removeEventListener('keydown', togglePause)
  }, [running])

  const recordLevelPerformance = useCallback((completedLevel) => {
    // First attempt = 3 stars, second = 2, and three or more = 1 star.
    const attempts = levelAttemptsRef.current[completedLevel] || 1
    const stars = attempts === 1 ? 3 : attempts === 2 ? 2 : 1
    setLevelStars((current) => ({ ...current, [completedLevel]: Math.max(current[completedLevel] || 0, stars) }))
  }, [])

  const startLevel = (nextLevel = 1, bonus = EMPTY_LEVEL_BONUS, autoPlayRun = false) => {
    const caveLevel = getSafeLevel(nextLevel)
    const appliedBonus = { ...EMPTY_LEVEL_BONUS, ...bonus }
    levelAttemptsRef.current[caveLevel] = (levelAttemptsRef.current[caveLevel] || 0) + 1
    setLevel(caveLevel)
    setLevelBonus(appliedBonus)
    setAutoPlay(Boolean(autoPlayRun))
    const maxHearts = MAX_HEARTS + appliedBonus.extraHeart
    const maxAmmo = getStartingAmmo(caveLevel) + appliedBonus.ammoBonus
    setHud({ ...initialHud, level: caveLevel, total: makeEnemies(caveLevel).length, ammo: maxAmmo, maxAmmo, hearts: maxHearts, maxHearts, coinTotal: makeCoins(caveLevel).length })
    setWon(false); setGameOver(false); setDoorOpen(false); setPaused(false); setShowShrine(false); setShowHome(false); setShowMap(false); setShowShop(false); setShowHelp(false); setRunning(true)
    setResetKey((key) => key + 1)
  }
  const start = (requestedLevel = unlockedLevel) => startLevel(requestedLevel)
  const restart = () => startLevel(level, levelBonus, autoPlay)
  const startAutoPlay = (requestedLevel = unlockedLevel) => startLevel(requestedLevel, EMPTY_LEVEL_BONUS, true)
  const buyShrineItem = (offer) => {
    if (shrinePurchased[offer.id] || hud.coins < offer.cost) return
    setHud((current) => ({ ...current, coins: current.coins - offer.cost }))
    setShrinePurchased((current) => ({ ...current, [offer.id]: true }))
    setShrineBonus((current) => ({
      ...current,
      ammoBonus: current.ammoBonus + (offer.bonus.ammoBonus || 0),
      extraHeart: current.extraHeart + (offer.bonus.extraHeart || 0),
      shieldCharges: current.shieldCharges + (offer.bonus.shieldCharges || 0),
    }))
  }
  const enterNextCave = () => startLevel(shrineNextLevel, shrineBonus, autoPlay)
  const openMap = () => { setGameOver(false); setPaused(false); setRunning(false); setShowShrine(false); setShowHome(false); setShowMap(true); setShowShop(false); setShowHelp(false) }
  const openShop = () => { setGameOver(false); setPaused(false); setRunning(false); setShowShrine(false); setShowHome(false); setShowMap(false); setShowShop(true); setShowHelp(false) }
  const openHelp = () => { setGameOver(false); setPaused(false); setRunning(false); setShowShrine(false); setShowHome(false); setShowMap(false); setShowShop(false); setShowHelp(true) }
  const openHome = (event) => { event?.preventDefault(); setGameOver(false); setPaused(false); setRunning(false); setShowShrine(false); setShowMap(false); setShowShop(false); setShowHelp(false); setShowHome(true) }

  if (showLanding) return <div className="app-shell"><LandingPage onStart={() => setShowLanding(false)} /></div>

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" onClick={openHome} aria-label="Temple of Boom home">
          <span className="brand-mark">✦</span><span>TEMPLE <em>OF</em><br />BOOM</span>
        </a>
        <div className="top-actions">
          <button className={`nav-button ${showMap ? 'active' : ''}`} onClick={openMap}><span className="button-icon">⌂</span> LEVEL MAP</button>
          <button className={`nav-button ${showHelp ? 'active' : ''}`} onClick={openHelp}><span className="button-icon">?</span> HOW TO PLAY</button>
          <button className="icon-button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn sound on' : 'Mute sound'}>{muted ? '◌' : '◖))'}</button>
          <button className="restart-button" onClick={restart}><span>↻</span> RESTART</button>
        </div>
      </header>

      <main id="top" className="main-content">
        <section className="game-heading">
          <div><p className="eyebrow">ANCIENT RUINS // SOLO MISSION</p><h1>Temple of <span>Boom</span></h1></div>
          <div className="mission-meta"><span className="live-dot" /> LIVE RUN <b>01</b></div>
        </section>

        <section className="game-frame">
          <div className="canvas-wrap">
            <TempleCanvas running={running} paused={paused} autoPlay={autoPlay} level={level} dress={dress} bonus={levelBonus} onScore={handleScore} onHud={handleHud} onCoinCollected={handleCoinCollected} onGameOver={handleGameOver} onWin={(completedLevel) => { setDoorOpen(true); if (completedLevel < MAX_LEVEL) setUnlockedLevel((current) => Math.max(current, completedLevel + 1)) }} onDoorEnter={(completedLevel) => { recordLevelPerformance(completedLevel); if (completedLevel < MAX_LEVEL) { setShrineNextLevel(completedLevel + 1); setShrinePurchased({}); setShrineBonus(EMPTY_LEVEL_BONUS); setShowShrine(true); setRunning(false); setPaused(false); setDoorOpen(false) } else { setWon(true); setRunning(false); setAutoPlay(false) } }} resetKey={resetKey} />
            {showHome && <HomeScreen onStart={start} onAutoPlay={() => startAutoPlay()} onLevels={openMap} onShop={openShop} onHelp={openHelp} unlockedLevel={unlockedLevel} />}
            {!showHome && showMap && <LevelMap onStart={start} onAutoPlay={startAutoPlay} onBack={openHome} unlockedLevel={unlockedLevel} levelStars={levelStars} />}
            {!showHome && showShop && <ShopScreen onBack={openHome} coinWallet={coinWallet} dress={dress} />}
            {!showHome && showHelp && <HelpScreen onBack={openHome} />}
            {showShrine && <ShrineScreen nextLevel={shrineNextLevel} coins={hud.coins} purchased={shrinePurchased} onBuy={buyShrineItem} onContinue={enterNextCave} autoPlay={autoPlay} onToggleAutoPlay={() => setAutoPlay((current) => !current)} />}
            {gameOver && <div className="game-overlay game-over-overlay"><div className="pause-card"><div className="overlay-kicker">RUN ENDED // SECTOR {String(level).padStart(2, '0')}</div><h2>TEMPLE <strong>LOST</strong></h2><p>The guardians overwhelmed you.<br />Regroup and try this cave again.</p><button className="primary-cta" onClick={restart}>RESTART CAVE <span>↻</span></button><button className="text-button" onClick={openHome}>RETURN HOME</button></div></div>}
            {!showHome && !showMap && !showShop && !showHelp && !showShrine && !running && !gameOver && <div className="game-overlay intro-overlay">
              <div className="overlay-kicker">A PIXEL PLATFORMER BY POKI</div>
              <h2>ENTER THE<br /><strong>TEMPLE</strong></h2>
              <p>Fight your way through the ruins.<br />Leave no guardian standing.</p>
              <button className="primary-cta" onClick={start}>PLAY NOW <span>→</span></button>
              <div className="overlay-hint">PRESS <b>PLAY NOW</b> TO BEGIN</div>
            </div>}
            {running && paused && !won && <div className="game-overlay pause-overlay"><div className="pause-card"><div className="overlay-kicker">MISSION ON HOLD</div><h2>PAUSED</h2><button className="primary-cta" onClick={() => setPaused(false)}>RESUME <span>→</span></button><button className="text-button" onClick={restart}>RESTART RUN</button></div></div>}
            {doorOpen && !won && <div className="door-objective"><span className="door-icon">↗</span><div><b>CAVE CLEAR — EXIT OPEN</b><small>MOVE TO THE CAVE OPENING · PRESS ↑ TO ENTER</small></div></div>}
            {won && <div className="game-overlay win-overlay"><div className="pause-card"><div className="overlay-kicker">RUN COMPLETE // LEVEL {String(MAX_LEVEL).padStart(2, '0')}</div><h2>BOOM!</h2><p>Every level cleared.<br />The temple is yours.</p><button className="primary-cta" onClick={start}>PLAY AGAIN <span>→</span></button><button className="text-button" onClick={openMap}>VIEW LEVEL MAP</button></div></div>}
            {running && autoPlay && <button className="auto-play-button" onClick={() => setAutoPlay(false)}>AUTO PILOT ACTIVE · STOP</button>}
            {running && !paused && !won && <button className="pause-button" onClick={() => setPaused(true)} aria-label="Pause">Ⅱ</button>}
          </div>
          {running && <div className="game-footer"><span><i className="status-dot" /> RUN IN PROGRESS</span><span>MOUSE AIM <b>•</b> CLICK FIRE <b>•</b> ARROWS MOVE <b>•</b> W / ↑ CLIMB</span><span>COINS <strong>{String(hud.coins || 0).padStart(2, '0')}/{String(hud.coinTotal || 0).padStart(2, '0')}</strong> <b>•</b> SCORE <strong>{String(hud.score).padStart(5, '0')}</strong></span></div>}
        </section>


      </main>
      <footer className="site-footer"><span>© 2024 TEMPLE OF BOOM</span><span>BUILT FOR THE BRAVE <i>✦</i></span></footer>
      <button className="keyboard-pause" onClick={() => running && setPaused(!paused)} aria-label="Toggle pause">P</button>
    </div>
  )
}

export default App

createRoot(document.getElementById('root')).render(<App />)
