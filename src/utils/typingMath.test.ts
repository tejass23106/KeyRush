import { describe, expect, it } from 'vitest';
import { calculateAccuracy, calculateWpm, computeMatching } from './typingMath';

describe('typing calculations', () => {
  it('normalizes matching from the beginning of the passage', () => {
    expect(computeMatching('hello world', 'hello x')).toEqual({
      matchedCount: 6,
      hasError: true,
      errorIndex: 6,
      isFinished: false,
    });
  });

  it('calculates WPM using five characters per word', () => {
    expect(calculateWpm(250, 60)).toBe(50);
    expect(calculateWpm(0, 10)).toBe(0);
  });

  it('uses correct attempts divided by total attempts for accuracy', () => {
    expect(calculateAccuracy(18, 20)).toBe(90);
    expect(calculateAccuracy(0, 0)).toBe(100);
    expect(calculateAccuracy(20, 20)).toBe(100);
    expect(calculateAccuracy(0, 1)).toBe(0);
  });

  it('bounds accuracy and treats empty input as 100%', () => {
    expect(calculateAccuracy(-1, 2)).toBe(0);
    expect(calculateAccuracy(3, 0)).toBe(100);
    expect(calculateAccuracy(999, 100)).toBe(100);
  });
});
