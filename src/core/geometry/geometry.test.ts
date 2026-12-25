import { describe, expect, it } from 'vitest'
import { area, centroid, containsPoint, signedArea } from './polygon'
import { projectOnSegment, segmentIntersection } from './segment'
import { vec } from './vec2'

const square = [vec(0, 0), vec(100, 0), vec(100, 100), vec(0, 100)]

describe('polygon', () => {
  it('computes area and orientation', () => {
    expect(area(square)).toBe(10000)
    expect(signedArea(square)).toBeGreaterThan(0)
    expect(signedArea([...square].reverse())).toBeLessThan(0)
  })
  it('computes the centroid', () => {
    expect(centroid(square)).toEqual({ x: 50, y: 50 })
  })
  it('tests point containment', () => {
    expect(containsPoint(square, vec(50, 50))).toBe(true)
    expect(containsPoint(square, vec(150, 50))).toBe(false)
  })
})

describe('segment', () => {
  it('projects a point onto a segment', () => {
    const hit = projectOnSegment(vec(30, 40), vec(0, 0), vec(100, 0))
    expect(hit).toEqual({ point: { x: 30, y: 0 }, t: 0.3, distance: 40 })
  })
  it('clamps the projection to the segment', () => {
    expect(projectOnSegment(vec(-50, 0), vec(0, 0), vec(100, 0)).t).toBe(0)
  })
  it('finds segment intersections', () => {
    expect(segmentIntersection(vec(0, 0), vec(100, 100), vec(0, 100), vec(100, 0))).toEqual({
      x: 50,
      y: 50,
    })
    expect(segmentIntersection(vec(0, 0), vec(10, 0), vec(0, 5), vec(10, 5))).toBeNull()
  })
})
