export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  lookDX: number;
  lookDY: number;
  lmbHeld: boolean;
  rmbHeld: boolean;
  lmbTapBuffered: boolean;
  rmbTapBuffered: boolean;
  interactBuffered: boolean;
  quickSwapBuffered: boolean;
  orderClipHeld: boolean;
  wheelDelta: number;
  pointerLocked: boolean;
}

export interface InputController {
  attach(): void;
  detach(): void;
  setActive(active: boolean): void;
  clearAll(): void;
  consumeFrame(): InputSnapshot;
  handleKeyDown(code: string, repeat: boolean): void;
  handleKeyUp(code: string): void;
  handlePointerDown(button: number): void;
  handlePointerUp(button: number): void;
  handleMouseMove(dx: number, dy: number): void;
  handleWheel(deltaY: number): void;
  handlePointerLockChange(locked: boolean): void;
  handleBlur(): void;
  onEscape?: () => void;
}

export function createInputController(target: HTMLElement | null): InputController {
  const heldKeys = new Set<string>();
  let active = false;
  let pointerLocked = false;
  let lmbHeld = false;
  let rmbHeld = false;
  let lmbTapBuffered = false;
  let rmbTapBuffered = false;
  let interactBuffered = false;
  let quickSwapBuffered = false;
  let orderClipHeld = false;
  let lookDX = 0;
  let lookDY = 0;
  let wheelDelta = 0;

  const ctrl: InputController = {
    onEscape: undefined,

    clearAll() {
      heldKeys.clear();
      lmbHeld = false;
      rmbHeld = false;
      lmbTapBuffered = false;
      rmbTapBuffered = false;
      interactBuffered = false;
      quickSwapBuffered = false;
      orderClipHeld = false;
      lookDX = 0;
      lookDY = 0;
      wheelDelta = 0;
    },

    setActive(next: boolean) {
      if (active !== next) {
        active = next;
        ctrl.clearAll();
      }
    },

    handleKeyDown(code: string, repeat: boolean) {
      if (code === 'Escape' && !repeat) {
        ctrl.clearAll();
        ctrl.onEscape?.();
        return;
      }
      if (!active) return;

      heldKeys.add(code);
      if (code === 'Tab') {
        orderClipHeld = true;
      }
      if (!repeat) {
        if (code === 'KeyE') interactBuffered = true;
        if (code === 'KeyQ') quickSwapBuffered = true;
      }
    },

    handleKeyUp(code: string) {
      heldKeys.delete(code);
      if (code === 'Tab') {
        orderClipHeld = false;
      }
    },

    handlePointerDown(button: number) {
      if (!active) return;
      if (button === 0) {
        lmbHeld = true;
        lmbTapBuffered = true;
      } else if (button === 2) {
        rmbHeld = true;
        rmbTapBuffered = true;
      }
    },

    handlePointerUp(button: number) {
      if (button === 0) lmbHeld = false;
      if (button === 2) rmbHeld = false;
    },

    handleMouseMove(dx: number, dy: number) {
      if (!active || !pointerLocked) return;
      lookDX += dx;
      lookDY += dy;
    },

    handleWheel(deltaY: number) {
      if (!active) return;
      wheelDelta += deltaY > 0 ? -1 : deltaY < 0 ? 1 : 0;
    },

    handlePointerLockChange(locked: boolean) {
      pointerLocked = locked;
      if (!locked) {
        ctrl.clearAll();
      }
    },

    handleBlur() {
      ctrl.clearAll();
    },

    consumeFrame(): InputSnapshot {
      const moveX =
        (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) -
        (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
      const moveZ =
        (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0) -
        (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0);

      const snap: InputSnapshot = {
        moveX,
        moveZ,
        lookDX,
        lookDY,
        lmbHeld,
        rmbHeld,
        lmbTapBuffered,
        rmbTapBuffered,
        interactBuffered,
        quickSwapBuffered,
        orderClipHeld,
        wheelDelta,
        pointerLocked,
      };

      lmbTapBuffered = false;
      rmbTapBuffered = false;
      interactBuffered = false;
      quickSwapBuffered = false;
      lookDX = 0;
      lookDY = 0;
      wheelDelta = 0;
      return snap;
    },

    attach() {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) {
          e.preventDefault();
        }
        ctrl.handleKeyDown(e.code, e.repeat);
      };
      const onKeyUp = (e: KeyboardEvent) => ctrl.handleKeyUp(e.code);
      const onPointerDown = (e: MouseEvent) => {
        if (active && target && e.target === target) {
          // If pointer lock was lost (e.g. screenshot / Alt-Tab), let the click re-lock without firing a stray grab/action
          if (document.pointerLockElement !== target) {
            return;
          }
          ctrl.handlePointerDown(e.button);
        }
      };
      const onPointerUp = (e: MouseEvent) => ctrl.handlePointerUp(e.button);
      const onMouseMove = (e: MouseEvent) => ctrl.handleMouseMove(e.movementX, e.movementY);
      const onWheel = (e: WheelEvent) => {
        if (active) ctrl.handleWheel(e.deltaY);
      };
      const onContextMenu = (e: MouseEvent) => {
        if (active) e.preventDefault();
      };
      const onLockChange = () => {
        const locked = document.pointerLockElement === target;
        ctrl.handlePointerLockChange(locked);
      };
      const onBlur = () => ctrl.handleBlur();
      const onVis = () => {
        if (document.hidden) ctrl.handleBlur();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('mousedown', onPointerDown);
      window.addEventListener('mouseup', onPointerUp);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('contextmenu', onContextMenu);
      document.addEventListener('pointerlockchange', onLockChange);
      window.addEventListener('blur', onBlur);
      document.addEventListener('visibilitychange', onVis);

      cleanup = () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('mousedown', onPointerDown);
        window.removeEventListener('mouseup', onPointerUp);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('wheel', onWheel);
        window.removeEventListener('contextmenu', onContextMenu);
        document.removeEventListener('pointerlockchange', onLockChange);
        window.removeEventListener('blur', onBlur);
        document.removeEventListener('visibilitychange', onVis);
      };
    },

    detach() {
      cleanup?.();
      cleanup = null;
      ctrl.clearAll();
    },
  };

  let cleanup: (() => void) | null = null;
  return ctrl;
}

