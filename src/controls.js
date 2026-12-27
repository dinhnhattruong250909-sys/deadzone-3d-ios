import * as THREE from 'three';

export class InputController {
  constructor(canvas, camera, callbacks) {
    this.canvas = canvas;
    this.camera = camera;
    this.callbacks = callbacks;

    this.moveVec = { x: 0, z: 0 };
    this.aimVec = { x: 0, z: 1 };
    this.aimActive = false;
    this.isFiring = false;
    this.usingMouse = false;

    this.keys = new Set();

    this.mouseNdc = new THREE.Vector2();
    this.mouseDown = false;
    this.raycaster = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
    this.mouseWorld = new THREE.Vector3();

    this.movePointerId = null;
    this.moveOrigin = { x: 0, y: 0 };
    this.aimPointerId = null;
    this.aimOrigin = { x: 0, y: 0 };
    this.stickRadius = 46;

    this.leftZone = document.getElementById('left-zone');
    this.rightZone = document.getElementById('right-zone');
    this.moveBase = document.getElementById('move-stick-base');
    this.moveKnob = document.getElementById('move-stick-knob');
    this.aimBase = document.getElementById('aim-stick-base');
    this.aimKnob = document.getElementById('aim-stick-knob');
    this.btnDash = document.getElementById('btn-dash');
    this.btnGrenade = document.getElementById('btn-grenade');
    this.btnCryo = document.getElementById('btn-cryo');
    this.btnStrike = document.getElementById('btn-strike');

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        this.keys.add(code);
      }
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.callbacks.onDash?.();
      } else if (code === 'KeyE') {
        this.callbacks.onGrenade?.();
      } else if (code === 'KeyQ') {
        this.callbacks.onCryo?.();
      } else if (code === 'KeyR' || code === 'KeyF') {
        this.callbacks.onStrike?.();
      } else if (code === 'Escape' || code === 'KeyP') {
        this.callbacks.onPauseToggle?.();
      } else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        this.callbacks.onUpgradeKey?.(Number(code.slice(-1)) - 1);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.resetTouchSticks();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.usingMouse = true;
      this._updateMouseNdc(e);
      if (e.button === 0) this.mouseDown = true;
      else if (e.button === 2) this.callbacks.onGrenade?.();
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.usingMouse = true;
      this._updateMouseNdc(e);
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Left Twin-Stick (Move)
    this.leftZone.addEventListener('pointerdown', (e) => {
      if (this.movePointerId !== null) return;
      e.preventDefault();
      this.usingMouse = false;
      this.movePointerId = e.pointerId;
      this.leftZone.setPointerCapture(e.pointerId);
      const rect = this.leftZone.getBoundingClientRect();
      this.moveOrigin.x = e.clientX;
      this.moveOrigin.y = e.clientY;
      this._positionBase(this.moveBase, e.clientX - rect.left, e.clientY - rect.top, false);
      this.moveBase.classList.add('active');
      this._updateMoveTouch(e.clientX, e.clientY);
    });

    this.leftZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.movePointerId) return;
      e.preventDefault();
      this._updateMoveTouch(e.clientX, e.clientY);
    });

    const releaseMove = (e) => {
      if (e.pointerId !== this.movePointerId) return;
      this.movePointerId = null;
      this.moveVec.x = 0;
      this.moveVec.z = 0;
      this.moveBase.classList.remove('active');
      this.moveBase.style.left = '';
      this.moveBase.style.bottom = '';
      this.moveBase.style.top = '';
      this.moveKnob.style.transform = 'translate3d(0px, 0px, 0)';
    };
    this.leftZone.addEventListener('pointerup', releaseMove);
    this.leftZone.addEventListener('pointercancel', releaseMove);

    // Right Twin-Stick (Aim & Fire)
    this.rightZone.addEventListener('pointerdown', (e) => {
      if (this.aimPointerId !== null) return;
      e.preventDefault();
      this.usingMouse = false;
      this.aimPointerId = e.pointerId;
      this.rightZone.setPointerCapture(e.pointerId);
      const rect = this.rightZone.getBoundingClientRect();
      this.aimOrigin.x = e.clientX;
      this.aimOrigin.y = e.clientY;
      this._positionBase(this.aimBase, e.clientX - rect.left, e.clientY - rect.top, true);
      this.aimBase.classList.add('active');
      this._updateAimTouch(e.clientX, e.clientY);
    });

    this.rightZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.aimPointerId) return;
      e.preventDefault();
      this._updateAimTouch(e.clientX, e.clientY);
    });

    const releaseAim = (e) => {
      if (e.pointerId !== this.aimPointerId) return;
      this.aimPointerId = null;
      this.aimActive = false;
      this.isFiring = false;
      this.aimBase.classList.remove('active');
      this.aimBase.style.left = '';
      this.aimBase.style.right = '';
      this.aimBase.style.bottom = '';
      this.aimBase.style.top = '';
      this.aimKnob.style.transform = 'translate3d(0px, 0px, 0)';
    };
    this.rightZone.addEventListener('pointerup', releaseAim);
    this.rightZone.addEventListener('pointercancel', releaseAim);

    // 4 Active Skill Buttons
    const bindSkillBtn = (btn, fn) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn?.();
      });
    };
    bindSkillBtn(this.btnDash, this.callbacks.onDash);
    bindSkillBtn(this.btnGrenade, this.callbacks.onGrenade);
    bindSkillBtn(this.btnCryo, this.callbacks.onCryo);
    bindSkillBtn(this.btnStrike, this.callbacks.onStrike);
  }

  _positionBase(el, localX, localY, isRight) {
    const half = el.offsetWidth / 2 || 56;
    const parent = el.parentElement;
    const clampedX = Math.max(half + 6, Math.min(parent.clientWidth - half - 6, localX));
    const clampedY = Math.max(half + 6, Math.min(parent.clientHeight - half - 6, localY));
    el.style.left = `${clampedX - half}px`;
    el.style.top = `${clampedY - half}px`;
    el.style.bottom = 'auto';
    if (isRight) el.style.right = 'auto';
  }

  _updateMoveTouch(cx, cy) {
    let dx = cx - this.moveOrigin.x;
    let dy = cy - this.moveOrigin.y;
    const dist = Math.hypot(dx, dy);
    const maxR = this.stickRadius;
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.moveKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    if (dist > 4) {
      this.moveVec.x = dx / maxR;
      this.moveVec.z = dy / maxR;
    } else {
      this.moveVec.x = 0;
      this.moveVec.z = 0;
    }
  }

  _updateAimTouch(cx, cy) {
    let dx = cx - this.aimOrigin.x;
    let dy = cy - this.aimOrigin.y;
    const dist = Math.hypot(dx, dy);
    const maxR = this.stickRadius;
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.aimKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    if (dist > 7) {
      this.aimVec.x = dx / dist;
      this.aimVec.z = dy / dist;
      this.aimActive = true;
      this.isFiring = dist > 10;
    } else {
      this.aimActive = false;
      this.isFiring = true;
    }
  }

  _updateMouseNdc(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  resetTouchSticks() {
    this.movePointerId = null;
    this.aimPointerId = null;
    this.moveVec.x = 0;
    this.moveVec.z = 0;
    this.aimActive = false;
    this.isFiring = false;
    this.moveBase.classList.remove('active');
    this.aimBase.classList.remove('active');
    this.moveBase.style.left = '';
    this.moveBase.style.top = '';
    this.moveBase.style.bottom = '';
    this.aimBase.style.left = '';
    this.aimBase.style.right = '';
    this.aimBase.style.top = '';
    this.aimBase.style.bottom = '';
    this.moveKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this.aimKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  sample(playerPos) {
    let mx = this.moveVec.x;
    let mz = this.moveVec.z;

    if (this.movePointerId === null) {
      let kx = 0;
      let kz = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
      const len = Math.hypot(kx, kz);
      if (len > 0) {
        mx = kx / len;
        mz = kz / len;
      }
    }

    let ax = this.aimVec.x;
    let az = this.aimVec.z;
    let firing = this.isFiring;

    if (this.aimPointerId === null && this.usingMouse) {
      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.aimPlane, this.mouseWorld)) {
        const dx = this.mouseWorld.x - playerPos.x;
        const dz = this.mouseWorld.z - playerPos.z;
        const len = Math.hypot(dx, dz);
        if (len > 0.1) {
          ax = dx / len;
          az = dz / len;
          this.aimVec.x = ax;
          this.aimVec.z = az;
        }
      }
      firing = this.mouseDown;
    }

    return {
      moveX: mx,
      moveZ: mz,
      aimX: ax,
      aimZ: az,
      firing,
      touchAiming: this.aimPointerId !== null,
    };
  }
}
