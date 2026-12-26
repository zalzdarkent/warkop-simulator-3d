import { describe, expect, it } from 'vitest';
import { createInputController } from '../src/game/input';

describe('input controller', () => {
  it('test_blur_and_pointerlock_exit_clear_all_held_inputs', () => {
    const ctrl = createInputController(null);
    ctrl.setActive(true);
    ctrl.handlePointerLockChange(true);
    ctrl.handleKeyDown('KeyW', false);
    ctrl.handleKeyDown('Tab', false);
    ctrl.handlePointerDown(0);
    ctrl.handleMouseMove(12, -4);

    ctrl.handleBlur();
    const afterBlur = ctrl.consumeFrame();
    expect(afterBlur.moveZ).toBe(0);
    expect(afterBlur.lmbHeld).toBe(false);
    expect(afterBlur.lmbTapBuffered).toBe(false);
    expect(afterBlur.orderClipHeld).toBe(false);
    expect(afterBlur.lookDX).toBe(0);

    ctrl.handleKeyDown('KeyD', false);
    ctrl.handlePointerDown(2);
    ctrl.handlePointerLockChange(false);
    const afterUnlock = ctrl.consumeFrame();
    expect(afterUnlock.moveX).toBe(0);
    expect(afterUnlock.rmbHeld).toBe(false);
    expect(afterUnlock.pointerLocked).toBe(false);
  });

  it('test_inactive_overlay_blocks_canvas_commits_and_consumes_tap_once', () => {
    const ctrl = createInputController(null);
    ctrl.setActive(false);
    ctrl.handlePointerDown(0);
    ctrl.handleKeyDown('KeyE', false);
    const paused = ctrl.consumeFrame();
    expect(paused.lmbTapBuffered).toBe(false);
    expect(paused.interactBuffered).toBe(false);

    ctrl.setActive(true);
    ctrl.handlePointerDown(0);
    const first = ctrl.consumeFrame();
    expect(first.lmbTapBuffered).toBe(true);
    const second = ctrl.consumeFrame();
    expect(second.lmbTapBuffered).toBe(false);
  });

  it('test_pause_escape_does_not_get_stuck_in_repeat', () => {
    const ctrl = createInputController(null);
    ctrl.setActive(true);
    ctrl.handleKeyDown('KeyE', false);
    ctrl.consumeFrame();
    ctrl.handleKeyDown('KeyE', true); // key repeat
    const repeated = ctrl.consumeFrame();
    expect(repeated.interactBuffered).toBe(false);
  });
});

