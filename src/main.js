import Phaser from 'phaser';
import './style.css';
import { LEVELS } from './levels.js';

const touch = { left: false, right: false, jump: false, jumpPressed: false };

for (const button of document.querySelectorAll('[data-key]')) {
  const key = button.dataset.key;
  const down = (event) => {
    event.preventDefault();
    if (key === 'jump' && !touch.jump) touch.jumpPressed = true;
    touch[key] = true;
    button.classList.add('active');
  };
  const up = (event) => {
    event.preventDefault();
    touch[key] = false;
    button.classList.remove('active');
  };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('pointerleave', up);
}

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  init(data) {
    this.levelIndex = data.levelIndex ?? 0;
    this.deaths = data.deaths ?? 0;
    this.locked = false;
    this.coyoteTime = 0;
    this.jumpBuffer = 0;
    this.currentPhase = 0;
    this.echoHistory = [];
    this.gravityDirection = 1;
    this.gravityFlipIndex = 0;
    this.jumpPowerIndex = 0;
    this.bombIndex = 0;
    this.nextBomb = 0;
  }

  create() {
    this.level = LEVELS[this.levelIndex];
    this.makeTextures();
    this.physics.world.setBounds(0, 0, this.level.width, 720);
    this.physics.world.checkCollision.down = false;
    this.physics.world.checkCollision.up = false;
    this.physics.world.checkCollision.left = !this.level.wraparound;
    this.physics.world.checkCollision.right = !this.level.wraparound;
    this.cameras.main.setBounds(0, 0, this.level.width, 720);
    this.cameras.main.setBackgroundColor('#ded9ce');

    this.drawBackdrop();
    this.platforms = this.physics.add.group({ allowGravity: false, immovable: true });
    this.fallingPlatforms = [];
    this.createPlatforms();
    this.createTraps();
    this.createDoor();
    this.createPlayer();
    this.createHud();
    this.createIntro();

    this.physics.add.collider(this.player, this.platforms, this.onPlatform, undefined, this);
    this.physics.add.collider(this.player, this.phasePlatforms);
    this.physics.add.collider(this.player, this.crates);
    this.physics.add.collider(this.crates, this.platforms);
    this.physics.add.collider(this.crates, this.crates);
    this.physics.add.collider(this.player, this.gates);
    this.physics.add.collider(this.player, this.breakableWalls);
    this.physics.add.overlap(this.player, this.spikes, this.killPlayer, this.isSpikeLive, this);
    this.physics.add.overlap(this.player, this.saws, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.pushers, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.droppers, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.fakeDoors, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.springs, this.hitSpring, undefined, this);
    this.physics.add.overlap(this.player, this.coins, this.collectCoin, undefined, this);
    this.physics.add.overlap(this.player, this.echoes, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.projectiles, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.deadlyBlocks, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.warps, this.hitWarp, undefined, this);
    this.physics.add.overlap(this.player, this.scaleButtons, this.hitScaleButton, undefined, this);
    this.physics.add.overlap(this.player, this.levers, this.hitLever, undefined, this);
    this.physics.add.overlap(this.player, this.bombs, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.ceilingSpikes, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.gravityPads, this.hitGravityPad, undefined, this);
    this.physics.add.overlap(this.player, this.suckZones, this.hitSuckZone, undefined, this);
    this.physics.add.overlap(this.player, this.elevatorSpikes, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.bossHazards, this.killPlayer, undefined, this);
    this.physics.add.overlap(this.player, this.bossStars, this.finishBoss, undefined, this);
    this.physics.add.overlap(this.player, this.door, this.completeLevel, undefined, this);
    this.physics.add.collider(this.projectiles, this.platforms, this.removeProjectile, undefined, this);
    this.physics.add.collider(this.projectiles, this.phasePlatforms, this.removeProjectile, undefined, this);
    this.physics.add.collider(this.projectiles, this.breakableWalls, this.hitBreakableWall, undefined, this);
    this.physics.add.collider(this.bombs, this.platforms, this.removeBomb, undefined, this);
    if (this.elevator) this.physics.add.collider(this.player, this.elevator);

    this.keys = this.input.keyboard.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.LEFT, right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      a: Phaser.Input.Keyboard.KeyCodes.A, d: Phaser.Input.Keyboard.KeyCodes.D,
      up: Phaser.Input.Keyboard.KeyCodes.UP, w: Phaser.Input.Keyboard.KeyCodes.W,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE, restart: Phaser.Input.Keyboard.KeyCodes.R
    });
    this.cameras.main.startFollow(this.player, true, .09, .09, -210, 0);
  }

  makeTextures() {
    if (this.textures.exists('pixel')) return;
    const g = this.make.graphics({ add: false });
    g.fillStyle(0xffffff).fillRect(0, 0, 32, 32).generateTexture('pixel', 32, 32).clear();
    g.fillStyle(0x17181d).fillRect(0, 0, 34, 46);
    g.fillStyle(0xf3efe5).fillRect(18, 11, 6, 7).fillRect(27, 11, 6, 7);
    g.fillStyle(0xff3b3b).fillRect(0, 39, 34, 7).generateTexture('hero', 34, 46).clear();
    g.fillStyle(0xe52e38).fillTriangle(0, 36, 24, 0, 48, 36).generateTexture('spike', 48, 36).clear();
    g.fillStyle(0xffc83d).fillCircle(16, 16, 13).lineStyle(3, 0xb97b18).strokeCircle(16, 16, 12)
      .fillStyle(0xffffff).fillCircle(12, 11, 3).generateTexture('coin', 32, 32).clear();
    g.fillStyle(0xffc83d).fillRect(0, 5, 54, 19).fillStyle(0x202126).fillRect(5, 0, 44, 8)
      .generateTexture('spring', 54, 24).clear();
    g.fillStyle(0xff244f).fillCircle(9, 9, 8).fillStyle(0xffffff).fillCircle(7, 6, 2)
      .generateTexture('bullet', 18, 18).clear();
    g.fillStyle(0x202126).fillCircle(28, 28, 27).fillStyle(0xff244f).fillCircle(28, 28, 16)
      .fillStyle(0xffffff).fillCircle(23, 22, 6).fillStyle(0x17181d).fillCircle(28, 28, 5)
      .generateTexture('turret', 56, 56).clear();
    g.lineStyle(7, 0x714ee8).strokeEllipse(24, 36, 38, 66).lineStyle(3, 0x67e8f9)
      .strokeEllipse(24, 36, 24, 52).generateTexture('warp', 48, 72).clear();
    g.fillStyle(0x17181d).fillRect(0, 8, 48, 16).fillStyle(0x67e8f9).fillRect(5, 2, 38, 12)
      .generateTexture('scaleButton', 48, 24).clear();
    g.fillStyle(0x8b5a35).fillRect(0, 0, 56, 56).lineStyle(4, 0x422b20).strokeRect(2, 2, 52, 52)
      .lineBetween(4, 4, 52, 52).lineBetween(52, 4, 4, 52).generateTexture('crate', 56, 56).clear();
    g.fillStyle(0x25262c).fillRect(4, 18, 40, 8).fillStyle(0xffc83d).fillCircle(34, 10, 8)
      .generateTexture('lever', 48, 28).clear();
    g.fillStyle(0x25262c).fillCircle(16, 17, 14).fillStyle(0xff3b3b).fillRect(13, 0, 6, 8)
      .fillStyle(0xffc83d).fillCircle(16, 2, 4).generateTexture('bomb', 32, 32).clear();
    g.fillStyle(0x6b4e49).fillRect(0, 0, 32, 32).lineStyle(3, 0x332523)
      .lineBetween(0, 16, 32, 16).lineBetween(16, 0, 16, 32).generateTexture('breakable', 32, 32).clear();
    g.fillStyle(0xe4313b);
    const points = [];
    for (let i = 0; i < 28; i++) {
      const a = i * Math.PI / 14; const r = i % 2 ? 23 : 31;
      points.push(new Phaser.Geom.Point(32 + Math.cos(a) * r, 32 + Math.sin(a) * r));
    }
    g.fillPoints(points, true).fillStyle(0x292a30).fillCircle(32, 32, 11).generateTexture('saw', 64, 64).clear();
    g.fillStyle(0x17181d).fillRect(0, 0, 58, 88).fillStyle(0xf1ede3).fillRect(7, 8, 44, 80);
    g.fillStyle(0xff3b3b).fillCircle(42, 46, 4).generateTexture('door', 58, 88).destroy();
  }

  drawBackdrop() {
    const graphics = this.add.graphics().setScrollFactor(.18).setDepth(-5);
    graphics.lineStyle(1, 0xc7c1b6, .75);
    for (let x = 0; x < this.level.width; x += 52) graphics.lineBetween(x, 0, x, 720);
    for (let y = 0; y < 720; y += 52) graphics.lineBetween(0, y, this.level.width, y);
    this.add.text(70, 46, String(this.levelIndex + 1).padStart(2, '0'), {
      fontFamily: 'Arial Black', fontSize: '150px', color: '#c1bbb0'
    }).setAlpha(.38).setScrollFactor(0).setDepth(-4);
  }

  createPlatforms() {
    for (const [x, y, w, h, type, delay] of this.level.platforms) {
      const platform = this.platforms.create(x + w / 2, y + h / 2, 'pixel')
        .setDisplaySize(w, h).setTint(type === 'fall' ? 0x3e3f45 : 0x202126)
        .setAlpha(type === 'invisible' ? 0 : 1);
      platform.body.setSize(32, 32).setOffset(0, 0);
      platform.refreshBody?.();
      platform.setData({ type, delay: delay ?? 0, falling: false });
      if (type !== 'invisible') this.add.rectangle(x + w / 2, y + 3, w, 6, type === 'fall' ? 0xff5c4f : 0x4b4d54);
      if (type === 'fall') this.fallingPlatforms.push(platform);
    }
    for (const [x, y, w, h] of this.level.fakePlatforms ?? []) {
      this.add.image(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x202126);
      this.add.rectangle(x + w / 2, y + 3, w, 6, 0x4b4d54);
    }

    this.phasePlatforms = this.physics.add.staticGroup();
    for (const [x, y, w, h, phase] of this.level.phasePlatforms ?? []) {
      const platform = this.phasePlatforms.create(x + w / 2, y + h / 2, 'pixel')
        .setDisplaySize(w, h).setTint(phase ? 0xf04d8b : 0x3588e8);
      platform.refreshBody();
      platform.setData('phase', phase);
    }
    this.updatePhasePlatforms();
  }

  createTraps() {
    this.spikes = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const [x, y, w, h, trigger, reverse, isStatic] of this.level.spikes) {
      const spike = this.spikes.create(x + w / 2, y + h, 'spike')
        .setOrigin(.5, 1).setDisplaySize(w, h).setScale(w / 48, isStatic ? h / 36 : 0.02).setAlpha(isStatic ? 1 : 0);
      spike.body.enable = Boolean(isStatic);
      spike.setData({ trigger, reverse, activated: Boolean(isStatic), fullScaleY: h / 36 });
    }

    this.saws = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const [x, y, radius, axis, range, duration] of this.level.saws) {
      const saw = this.saws.create(x, y, 'saw').setDisplaySize(radius * 2, radius * 2);
      saw.body.setCircle(27, 5, 5);
      this.tweens.add({ targets: saw, [axis]: axis === 'x' ? x + range : y + range, duration, ease: 'Sine.inOut', yoyo: true, repeat: -1 });
    }

    this.pushers = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const [x, y, w, h, trigger, speed] of this.level.pushers ?? []) {
      const wall = this.pushers.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0xd72f3b);
      wall.setData({ trigger, speed, activated: false });
    }

    this.droppers = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const [x, y, w, h, trigger] of this.level.droppers ?? []) {
      const block = this.droppers.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x2a2b31);
      block.setData({ trigger, activated: false });
      this.add.rectangle(x + w / 2, y + h - 4, w, 8, 0xd72f3b);
    }

    this.springs = this.physics.add.staticGroup();
    for (const [x, y, w, h, power] of this.level.springs ?? []) {
      const spring = this.springs.create(x + w / 2, y + h / 2, 'spring').setDisplaySize(w, h);
      spring.refreshBody();
      spring.setData({ power, cooldown: 0 });
    }

    this.coins = this.physics.add.staticGroup();
    for (const [x, y, action, target] of this.level.coins ?? []) {
      const coin = this.coins.create(x, y, 'coin').setData({ action, target });
      this.tweens.add({ targets: coin, y: y - 7, duration: 600, ease: 'Sine.inOut', yoyo: true, repeat: -1, onUpdate: () => coin.refreshBody() });
    }

    this.projectiles = this.physics.add.group({ allowGravity: false });
    this.turrets = [];
    for (const [x, y, trigger, interval, speed] of this.level.turrets ?? []) {
      const sprite = this.add.image(x, y, 'turret');
      this.turrets.push({ x, y, trigger, interval, speed, nextShot: 0, sprite });
      this.tweens.add({ targets: sprite, angle: 5, duration: 420, ease: 'Sine.inOut', yoyo: true, repeat: -1 });
    }

    this.deadlyBlocks = this.physics.add.staticGroup();
    for (const [x, y, w, h, invisible] of this.level.deadlyBlocks ?? []) {
      const block = this.deadlyBlocks.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0xc42d3a).setAlpha(invisible ? 0 : 1);
      block.refreshBody();
    }

    this.warps = this.physics.add.group({ allowGravity: false, immovable: true });
    for (const [x, y, targetX, targetY, axis, range, duration] of this.level.warps ?? []) {
      const warp = this.warps.create(x, y, 'warp');
      warp.setData({ targetX, targetY });
      if (axis && range) {
        this.tweens.add({
          targets: warp, [axis]: warp[axis] + range, duration, ease: 'Sine.inOut', yoyo: true, repeat: -1,
          onUpdate: () => warp.body.updateFromGameObject()
        });
      }
    }

    this.scaleButtons = this.physics.add.staticGroup();
    for (const [x, y, scale] of this.level.scaleButtons ?? []) {
      const button = this.scaleButtons.create(x, y, 'scaleButton').setData('playerScale', scale);
      button.refreshBody();
      this.add.text(x, y - 35, `×${scale}`, { fontFamily: 'monospace', fontSize: '13px', color: '#206d7a' }).setOrigin(.5);
    }

    this.crates = this.physics.add.group({ bounceX: 0, bounceY: 0 });
    for (const [x, y, size] of this.level.crates ?? []) {
      const crate = this.crates.create(x, y, 'crate').setDisplaySize(size, size);
      crate.body.setGravityY(2050).setMaxVelocity(260, 900).setDragX(160);
    }

    this.gates = this.physics.add.staticGroup();
    for (const [x, y, w, h] of this.level.gates ?? []) {
      const gate = this.gates.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x454752);
      gate.refreshBody();
    }

    this.levers = this.physics.add.staticGroup();
    for (const [x, y, target, fake] of this.level.levers ?? []) {
      const lever = this.levers.create(x, y, 'lever').setData({ target, fake, used: false });
      lever.refreshBody();
    }

    this.bombs = this.physics.add.group();

    this.breakableWalls = this.physics.add.staticGroup();
    for (const [x, y, w, h, hp] of this.level.breakableWalls ?? []) {
      const wall = this.breakableWalls.create(x + w / 2, y + h / 2, 'breakable').setDisplaySize(w, h).setData('hp', hp);
      wall.refreshBody();
      const label = this.add.text(x + w / 2, y - 24, `${hp} HITS`, { fontFamily: 'monospace', fontSize: '13px', color: '#6b4e49' }).setOrigin(.5);
      wall.setData('label', label);
    }

    this.ceilingSpikes = this.physics.add.staticGroup();
    for (const [x, y, w, h] of this.level.ceilingSpikes ?? []) {
      const spike = this.ceilingSpikes.create(x + w / 2, y, 'spike').setOrigin(.5, 0).setDisplaySize(w, h).setFlipY(true);
      spike.refreshBody();
    }
    for (const [x, y, w, h] of this.level.fakeSpikes ?? []) {
      this.add.image(x + w / 2, y + h, 'spike').setOrigin(.5, 1).setDisplaySize(w, h).setTint(0x34353c);
    }

    this.gravityPads = this.physics.add.staticGroup();
    for (const [x, y] of this.level.gravityPads ?? []) {
      const pad = this.gravityPads.create(x, y - 22, 'pixel').setDisplaySize(40, 40).setTint(0x7a4de8).setAlpha(.72).setData('used', false);
      pad.refreshBody();
    }
    this.suckZones = this.physics.add.staticGroup();
    for (const [x, y, w, h] of this.level.suckZones ?? []) {
      const zone = this.suckZones.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x67e8f9).setAlpha(.2).setData('used', false);
      zone.refreshBody();
    }

    this.createElevator();
    this.createBoss();
    this.createBlackHole();
  }

  createDoor() {
    const [x, y, w, h] = this.level.door;
    this.door = this.physics.add.staticImage(x + w / 2, y + h / 2, 'door').setDisplaySize(w, h);
    this.doorLabel = this.add.text(x + 8, y - 24, 'EXIT', { fontFamily: 'monospace', fontSize: '14px', color: '#17181d' });
    this.doorMoveIndex = 0;
    this.doorMoving = false;

    this.fakeDoors = this.physics.add.staticGroup();
    for (const [fx, fy, fw, fh] of this.level.fakeDoors ?? []) {
      const fake = this.fakeDoors.create(fx + fw / 2, fy + fh / 2, 'door').setDisplaySize(fw, fh).setTint(0xffdddd);
      fake.refreshBody();
      this.add.text(fx + 8, fy - 24, 'EXIT?', { fontFamily: 'monospace', fontSize: '14px', color: '#b32934' });
    }
  }

  createPlayer() {
    const [x, y] = this.level.spawn;
    this.player = this.physics.add.sprite(x, y, 'hero').setOrigin(.5, 1);
    const gravity = this.level.flappy ? 1150 : 2050;
    this.player.body.setSize(30, 44).setOffset(2, 2).setGravityY(gravity).setMaxVelocity(600, 1150);
    this.player.setCollideWorldBounds(true);

    this.echoes = this.physics.add.group({ allowGravity: false, immovable: true });
    const echoDelays = this.level.echoDelays ?? (this.level.echoDelay ? [this.level.echoDelay] : []);
    this.echoesList = echoDelays.map((delay, index) => {
      const echo = this.echoes.create(x, y, 'hero').setOrigin(.5, 1)
        .setTint(index ? 0x8f35ef : 0xf02f65).setAlpha(index ? .48 : .65).setVisible(false);
      echo.body.enable = false;
      echo.body.setSize(30, 44).setOffset(2, 2);
      echo.setData('delay', delay);
      return echo;
    });
  }

  createHud() {
    const style = { fontFamily: 'DM Mono, monospace', fontSize: '16px', color: '#17181d', backgroundColor: '#ded9cedd', padding: { x: 10, y: 7 } };
    this.add.text(18, 18, this.level.name, style).setScrollFactor(0).setDepth(20);
    this.add.text(1262, 18, `DEATHS  ${this.deaths}`, style).setOrigin(1, 0).setScrollFactor(0).setDepth(20);
    this.effectText = this.add.text(640, 23, '', {
      fontFamily: 'DM Mono, monospace', fontSize: '16px', color: '#ffffff', backgroundColor: '#d72f3bdd', padding: { x: 10, y: 7 }
    }).setOrigin(.5, 0).setScrollFactor(0).setDepth(20).setVisible(false);
  }

  createIntro() {
    this.locked = true;
    const shade = this.add.rectangle(640, 360, 1280, 720, 0x101116, .94).setScrollFactor(0).setDepth(50);
    const introTitle = this.level.chapterTitle ?? (this.levelIndex ? this.level.name : '방심하지 마.');
    const introHint = this.level.chapterTitle ? `${this.level.name}\n\n${this.level.hint}` : this.level.hint;
    const title = this.add.text(640, 280, introTitle, {
      fontFamily: 'Black Han Sans, Arial Black', fontSize: '68px', color: '#f2eee6', align: 'center'
    }).setOrigin(.5).setScrollFactor(0).setDepth(51);
    const hint = this.add.text(640, 380, introHint, { fontFamily: 'DM Mono, monospace', fontSize: '18px', color: '#ff5c4f', align: 'center' })
      .setOrigin(.5).setScrollFactor(0).setDepth(51);
    const prompt = this.add.text(640, 438, 'SPACE 또는 화면을 눌러 시작', { fontFamily: 'DM Mono, monospace', fontSize: '14px', color: '#a0a2aa' })
      .setOrigin(.5).setScrollFactor(0).setDepth(51);
    this.tweens.add({ targets: prompt, alpha: .25, duration: 650, yoyo: true, repeat: -1 });
    const start = () => {
      if (!this.locked) return;
      this.locked = false;
      this.tweens.add({ targets: [shade, title, hint, prompt], alpha: 0, duration: 260, onComplete: () => [shade, title, hint, prompt].forEach(o => o.destroy()) });
      this.input.off('pointerdown', start);
    };
    this.input.on('pointerdown', start);
    this.input.keyboard.once('keydown-SPACE', start);
  }

  onPlatform(player, platform) {
    if (platform.getData('type') !== 'fall' || platform.getData('falling') || !player.body.touching.down) return;
    platform.setData('falling', true);
    this.time.delayedCall(platform.getData('delay') * 1000, () => {
      if (!platform.active) return;
      platform.body.setAllowGravity(true).setImmovable(false).setGravityY(1700);
      platform.setVelocityY(40);
    });
  }

  hitSpring(player, spring) {
    if (player.body.velocity.y < 0 || this.time.now < spring.getData('cooldown')) return;
    spring.setData('cooldown', this.time.now + 220);
    player.setVelocityY(-spring.getData('power'));
    this.tweens.add({ targets: spring, scaleY: .45, duration: 70, yoyo: true });
    this.cameras.main.shake(80, .003);
  }

  hitWarp(player, warp) {
    if (player.getData('warpLocked')) return;
    player.setData('warpLocked', true);
    player.setPosition(warp.getData('targetX'), warp.getData('targetY')).setVelocityY(0);
    player.body.updateFromGameObject();
    this.cameras.main.centerOn(player.x, player.y);
    this.cameras.main.flash(110, 103, 232, 249, false);
  }

  updateWarpLock() {
    if (!this.player.getData('warpLocked')) return;
    const playerBounds = this.player.getBounds();
    const stillInside = this.warps.getChildren().some(warp =>
      warp.active && Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, warp.getBounds())
    );
    if (!stillInside) this.player.setData('warpLocked', false);
  }

  hitScaleButton(player, button) {
    const scale = button.getData('playerScale');
    if (player.getData('playerScale') === scale) return;
    player.setData('playerScale', scale);
    player.setScale(scale);
    player.body.setSize(30, 44).setOffset(2, 2).updateFromGameObject();
    this.tweens.add({ targets: button, scaleY: .45, duration: 80, yoyo: true });
    this.cameras.main.shake(80, .003);
  }

  hitGravityPad(_player, pad) {
    if (pad.getData('used')) return;
    pad.setData('used', true).setTint(0xffc83d);
    this.setGravityDirection(-this.gravityDirection);
  }

  hitSuckZone(_player, zone) {
    if (zone.getData('used')) return;
    zone.setData('used', true).setAlpha(.5);
    this.setGravityDirection(-1);
  }

  createElevator() {
    this.elevatorSpikes = this.physics.add.group({ allowGravity: false, immovable: true });
    if (!this.level.elevator) { this.elevator = null; return; }
    const [x0, x1, groundY, topY, spikeXs] = this.level.elevator;
    this.elevator = this.physics.add.image((x0 + x1) / 2, groundY, 'pixel').setOrigin(.5, 0)
      .setDisplaySize(x1 - x0, 14).setTint(0x202126).setImmovable(true).setAllowGravity(false);
    this.elevator.setData({ x0, x1, groundY, topY });
    for (const x of spikeXs) {
      const spike = this.elevatorSpikes.create(x, groundY, 'spike').setOrigin(.5, 1).setDisplaySize(34, 28);
      spike.setData('elevatorX', x);
    }
  }

  createBoss() {
    this.bossHazards = this.physics.add.group({ allowGravity: false, immovable: true });
    this.bossStars = this.physics.add.staticGroup();
    this.bossState = this.level.boss ? 'idle' : 'none';
    this.bossDone = !this.level.boss;
    this.bossNextRain = 0;
    this.bossDropsSpawned = false;
    this.bossFloorCollapsed = false;
    this.collapsedBossPlatforms = [];
    if (!this.level.boss) return;
    const [x, baseY] = this.level.boss.guard;
    this.bossGuard = this.bossHazards.create(x, baseY, 'spike').setOrigin(.5, 1).setDisplaySize(42, 54).setTint(0xff244f);
    const [starX, starY] = this.level.boss.star;
    this.bossStar = this.bossStars.create(starX, starY, 'coin').setTint(0xffe066).setScale(1.35).setVisible(false);
    this.bossStar.body.enable = false;
  }

  createBlackHole() {
    this.blackHoleActive = false;
    this.blackHoleVisuals = [];
    if (!this.level.blackHole) return;
    const [x, y, radius] = this.level.blackHole;
    const ring = this.add.circle(x, y, radius, 0x714ee8, .06).setStrokeStyle(2, 0x714ee8, .5).setVisible(false);
    const core = this.add.circle(x, y, 22, 0x17131f, 1).setStrokeStyle(5, 0x714ee8).setVisible(false);
    this.blackHoleVisuals = [ring, core];
  }

  updateBlackHole(delta) {
    if (!this.level.blackHole) return;
    const [x, y, radius] = this.level.blackHole;
    const dx = x - this.player.x; const dy = y - (this.player.y - this.player.displayHeight / 2);
    const distance = Math.hypot(dx, dy);
    if (!this.blackHoleActive && distance < 68) {
      this.blackHoleActive = true;
      this.blackHoleVisuals.forEach(item => item.setVisible(true));
      this.cameras.main.shake(150, .006);
    }
    if (!this.blackHoleActive || distance >= radius || distance < 1) return;
    const pull = 210 * (1 - distance / radius);
    this.player.setVelocity(
      this.player.body.velocity.x + dx / distance * pull * delta / 1000,
      this.player.body.velocity.y + dy / distance * pull * delta / 1000
    );
    if (distance < 24) this.killPlayer();
  }

  updateElevator(delta) {
    if (!this.elevator) return;
    const data = this.elevator.data.values;
    const playerBottom = this.player.body.bottom;
    const riding = this.player.body.right > data.x0 && this.player.body.left < data.x1
      && Math.abs(playerBottom - this.elevator.y) < 13 && this.player.body.velocity.y >= 0;
    const oldY = this.elevator.y;
    const speed = riding ? -60 : 90;
    const nextY = Phaser.Math.Clamp(oldY + speed * delta / 1000, data.topY, data.groundY);
    this.elevator.setY(nextY);
    this.elevator.body.updateFromGameObject();
    if (riding && nextY !== oldY) {
      this.player.y += nextY - oldY;
      this.player.body.updateFromGameObject();
    }
    for (const spike of this.elevatorSpikes.getChildren()) {
      spike.setPosition(spike.getData('elevatorX'), nextY);
      spike.body.updateFromGameObject();
    }
  }

  spawnBossRain() {
    const x = Phaser.Math.Between(260, 1040);
    const bomb = this.bombs.get(x, 30, 'bomb');
    if (!bomb) return;
    bomb.enableBody(true, x, 30, true, true);
    bomb.body.setCircle(14, 2, 2).setGravityY(1900);
    bomb.setVelocityY(40);
  }

  updateBoss(time, delta) {
    if (!this.level.boss || this.bossDone) return;
    if (this.bossState === 'idle') {
      if (Math.abs(this.player.x - this.bossGuard.x) < 150) {
        this.bossState = 'rush'; this.bossPhaseAt = time; this.bossGuard.setVelocityX(-390);
      }
      return;
    }
    if (this.bossState === 'rush') {
      if (this.bossGuard.x < 205) this.bossGuard.setVelocityX(390);
      if (this.bossGuard.x > 1075) this.bossGuard.setVelocityX(-390);
      if (time - this.bossPhaseAt > 6500) {
        this.bossState = 'rain'; this.bossPhaseAt = time; this.bossNextRain = time; this.bossGuard.setVelocityX(105);
      }
    } else if (this.bossState === 'rain') {
      if (this.bossGuard.x < 205 || this.bossGuard.x > 1075) this.bossGuard.setVelocityX(-this.bossGuard.body.velocity.x);
      if (time >= this.bossNextRain) { this.spawnBossRain(); this.bossNextRain = time + 450; }
      if (time - this.bossPhaseAt > 7000) {
        this.bossState = 'climb'; this.bossPhaseAt = time; this.bossNextRain = time + 800;
        this.bossCollapseAt = time + 1200;
        this.bossGuard.disableBody(true, true); this.spawnBossPlatforms();
      }
    } else if (this.bossState === 'climb' && time >= this.bossNextRain) {
      this.spawnBossRain(); this.bossNextRain = time + 1100;
    }
    if (this.bossState === 'climb' && !this.bossFloorCollapsed && time >= this.bossCollapseAt) this.collapseBossFloor();
    void delta;
  }

  spawnBossPlatforms() {
    if (this.bossDropsSpawned) return;
    this.bossDropsSpawned = true;
    for (const [x, y, w, h, fake] of this.level.boss.drops) {
      if (fake) this.add.image(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x202126);
      else {
        const platform = this.platforms.create(x + w / 2, y + h / 2, 'pixel').setDisplaySize(w, h).setTint(0x34353c);
        platform.body.setAllowGravity(false).setImmovable(true);
        platform.setData({ type: 'fall', delay: .25, falling: false });
      }
    }
    this.bossStar.setVisible(true); this.bossStar.body.enable = true; this.bossStar.refreshBody();
  }

  collapseBossFloor() {
    this.bossFloorCollapsed = true;
    const [x0, x1, y] = this.level.boss.collapse;
    for (const platform of this.platforms.getChildren()) {
      if (!platform.active || platform.getData('type') === 'fall') continue;
      if (platform.y >= y && platform.x >= x0 && platform.x <= x1) {
        this.collapsedBossPlatforms.push({ platform, x: platform.x, y: platform.y });
        platform.disableBody(true, true);
      }
    }
    this.cameras.main.shake(300, .012);
  }

  finishBoss() {
    if (this.bossDone) return;
    this.bossDone = true; this.bossState = 'done';
    this.bossStar.disableBody(true, true);
    for (const bomb of this.bombs.getChildren()) if (bomb.active) bomb.disableBody(true, true);
    for (const item of this.collapsedBossPlatforms) {
      item.platform.enableBody(true, item.x, item.y, true, true).setImmovable(true).setAllowGravity(false);
    }
    this.cameras.main.flash(300, 255, 224, 102, false);
  }

  hitLever(_player, lever) {
    if (lever.getData('used')) return;
    lever.setData('used', true).setTint(lever.getData('fake') ? 0xff244f : 0x67e8f9).setAngle(-28);
    if (lever.getData('fake')) {
      this.time.delayedCall(90, () => this.killPlayer());
      return;
    }
    const gate = this.gates.getChildren()[lever.getData('target')];
    if (!gate) return;
    gate.body.enable = false;
    this.tweens.add({ targets: gate, y: gate.y - gate.displayHeight, alpha: .1, duration: 380, ease: 'Back.in' });
  }

  spawnBomb() {
    const rain = this.level.bombRain;
    if (!rain) return;
    const x = rain.positions[this.bombIndex % rain.positions.length];
    this.bombIndex++;
    const bomb = this.bombs.get(x, 24, 'bomb');
    if (!bomb) return;
    bomb.enableBody(true, x, 24, true, true);
    bomb.body.setCircle(14, 2, 2).setGravityY(1850).setMaxVelocity(0, 1050);
    bomb.setVelocity(0, 40).setAngularVelocity(this.bombIndex % 2 ? 240 : -240);
  }

  removeBomb(bomb) {
    if (!bomb?.active) return;
    bomb.disableBody(true, true);
    this.cameras.main.shake(55, .002);
  }

  hitBreakableWall(projectile, wall) {
    this.removeProjectile(projectile);
    if (!wall?.active) return;
    const hp = wall.getData('hp') - 1;
    wall.setData('hp', hp);
    const label = wall.getData('label');
    if (label) label.setText(hp > 0 ? `${hp} HITS` : 'BROKEN');
    this.cameras.main.shake(100, .005);
    if (hp <= 0) {
      wall.body.enable = false;
      this.tweens.add({ targets: wall, alpha: 0, scaleX: .1, duration: 220, onComplete: () => wall.disableBody(true, true) });
      if (label) this.tweens.add({ targets: label, alpha: 0, duration: 300 });
    } else {
      wall.setTint(hp === 1 ? 0xd66b57 : 0xa7685c);
    }
  }

  updatePhasePlatforms() {
    if (!this.phasePlatforms) return;
    for (const platform of this.phasePlatforms.getChildren()) {
      const enabled = platform.getData('phase') === this.currentPhase;
      platform.body.enable = enabled;
      platform.setAlpha(enabled ? 1 : .16);
    }
  }

  togglePhase() {
    if (!this.level.phasePlatforms?.length) return;
    this.currentPhase = this.currentPhase ? 0 : 1;
    this.updatePhasePlatforms();
    this.cameras.main.flash(70, this.currentPhase ? 240 : 53, this.currentPhase ? 77 : 136, this.currentPhase ? 139 : 232, false);
  }

  updateEchoes(time) {
    if (!this.echoesList?.length) return;
    this.echoHistory.push({ time, x: this.player.x, y: this.player.y, flipX: this.player.flipX });
    const longestDelay = Math.max(...this.echoesList.map(echo => echo.getData('delay')));
    const oldestNeeded = time - longestDelay - 80;
    while (this.echoHistory.length > 2 && this.echoHistory[1].time < oldestNeeded) this.echoHistory.shift();

    for (const echo of this.echoesList) {
      const targetTime = time - echo.getData('delay');
      let target;
      for (let i = this.echoHistory.length - 1; i >= 0; i--) {
        if (this.echoHistory[i].time <= targetTime) { target = this.echoHistory[i]; break; }
      }
      if (!target) continue;
      if (!echo.visible) {
        echo.setVisible(true);
        echo.body.enable = true;
        this.cameras.main.shake(120, .004);
      }
      echo.setPosition(target.x, target.y).setFlipX(target.flipX);
      echo.body.updateFromGameObject();
    }
  }

  setGravityDirection(direction) {
    if (direction === this.gravityDirection) return;
    this.gravityDirection = direction;
    this.player.body.setGravityY(2050 * direction);
    this.player.setFlipY(direction < 0);
    this.player.setVelocityY(260 * direction);
    this.coyoteTime = 0;
    this.cameras.main.flash(130, 118, 64, 190, false);
    this.cameras.main.shake(120, .004);
  }

  collectCoin(_player, coin) {
    const action = coin.getData('action');
    const target = coin.getData('target');
    this.tweens.killTweensOf(coin);
    coin.disableBody(true, true);
    if (action === 'drop') {
      const block = this.droppers.getChildren()[target];
      if (block) this.activateDropper(block);
    }
  }

  fireTurret(turret) {
    const predictedX = this.player.x + this.player.body.velocity.x * .32;
    const predictedY = this.player.y + this.player.body.velocity.y * .12;
    const angle = Phaser.Math.Angle.Between(turret.x, turret.y, predictedX, predictedY);
    const bullet = this.projectiles.get(turret.x, turret.y, 'bullet');
    if (!bullet) return;
    bullet.enableBody(true, turret.x, turret.y, true, true);
    bullet.body.setCircle(8, 1, 1).setAllowGravity(false);
    bullet.setVelocity(Math.cos(angle) * turret.speed, Math.sin(angle) * turret.speed);
    bullet.setAngularVelocity(720);
    const shotId = (bullet.getData('shotId') ?? 0) + 1;
    bullet.setData('shotId', shotId);
    this.tweens.add({ targets: turret.sprite, scale: 1.28, duration: 55, yoyo: true });
    this.time.delayedCall(3200, () => {
      if (bullet.active && bullet.getData('shotId') === shotId) bullet.disableBody(true, true);
    });
  }

  removeProjectile(projectile) {
    if (projectile?.active) projectile.disableBody(true, true);
  }

  activateDropper(block) {
    if (block.getData('activated')) return;
    block.setData('activated', true);
    block.body.setAllowGravity(true).setImmovable(false).setGravityY(2400);
    block.setVelocityY(60);
  }

  moveDoor(targetX, targetY) {
    this.doorMoving = true;
    this.tweens.add({
      targets: this.door,
      x: targetX + this.door.displayWidth / 2,
      y: targetY === undefined ? this.door.y : targetY + this.door.displayHeight / 2,
      duration: 430, ease: 'Back.in',
      onUpdate: () => {
        this.door.refreshBody();
        this.doorLabel.x = this.door.x - this.door.displayWidth / 2 + 8;
        this.doorLabel.y = this.door.y - this.door.displayHeight / 2 - 24;
      },
      onComplete: () => { this.doorMoving = false; this.doorMoveIndex++; }
    });
  }

  activateSpike(spike) {
    spike.setData('activated', true);
    spike.setAlpha(1);
    this.tweens.add({
      targets: spike, scaleY: spike.getData('fullScaleY'), duration: 120, ease: 'Back.out',
      onStart: () => { spike.body.enable = true; },
      onUpdate: () => spike.body.updateFromGameObject()
    });
  }

  isSpikeLive(_player, spike) { return spike.body.enable && spike.scaleY > .25; }

  killPlayer() {
    if (this.locked) return;
    this.locked = true;
    this.player.setTint(0xff3b3b).setVelocity(0, -260).setAngularVelocity(260);
    this.cameras.main.shake(180, .012);
    this.time.delayedCall(380, () => this.scene.restart({ levelIndex: this.levelIndex, deaths: this.deaths + 1 }));
  }

  completeLevel() {
    if (this.locked) return;
    if (this.level.blackHole && !this.blackHoleActive) return;
    if (this.level.boss && !this.bossDone) return;
    this.locked = true;
    this.player.setVelocity(0, 0).setVisible(false);
    this.cameras.main.flash(260, 255, 255, 255);
    if (this.levelIndex < LEVELS.length - 1) {
      this.time.delayedCall(420, () => this.scene.restart({ levelIndex: this.levelIndex + 1, deaths: this.deaths }));
    } else this.time.delayedCall(350, () => this.showEnding());
  }

  showEnding() {
    const shade = this.add.rectangle(640, 360, 1280, 720, 0x101116, .96).setScrollFactor(0).setDepth(50);
    this.add.text(640, 255, 'ALL CLEAR', { fontFamily: 'DM Mono, monospace', fontSize: '16px', color: '#ff3b3b' }).setOrigin(.5).setScrollFactor(0).setDepth(51);
    this.add.text(640, 335, '끝까지 의심했군요.', { fontFamily: 'Black Han Sans, Arial Black', fontSize: '64px', color: '#f2eee6' }).setOrigin(.5).setScrollFactor(0).setDepth(51);
    this.add.text(640, 415, `총 ${this.deaths}번 당했습니다.\n\nSPACE를 누르면 처음부터`, { fontFamily: 'DM Mono, monospace', fontSize: '17px', color: '#aaaeb8', align: 'center' }).setOrigin(.5).setScrollFactor(0).setDepth(51);
    this.input.keyboard.once('keydown-SPACE', () => this.scene.restart({ levelIndex: 0, deaths: 0 }));
    void shade;
  }

  update(time, delta) {
    if (!this.player || this.locked) return;
    let left = this.keys.left.isDown || this.keys.a.isDown || touch.left;
    let right = this.keys.right.isDown || this.keys.d.isDown || touch.right;
    const reversed = this.level.controlZone
      && this.player.x >= this.level.controlZone[0]
      && this.player.x <= this.level.controlZone[1];
    if (reversed) [left, right] = [right, left];
    const phaseLabel = this.level.phasePlatforms?.length
      ? `WORLD: ${this.currentPhase ? 'PINK' : 'BLUE'}`
      : '';
    const gravityLabel = this.gravityDirection < 0 ? 'GRAVITY: UP' : '';
    const jumpPower = this.level.jumpPowers?.[this.jumpPowerIndex];
    const jumpLabel = jumpPower ? `NEXT JUMP: ${jumpPower < 600 ? 'LOW' : jumpPower > 900 ? 'SUPER' : 'NORMAL'}` : '';
    const effectLabel = reversed ? 'CONTROLS REVERSED' : gravityLabel || phaseLabel || jumpLabel;
    this.effectText.setVisible(Boolean(effectLabel)).setText(effectLabel);
    if (gravityLabel) this.effectText.setBackgroundColor('#7138aedd');
    else if (phaseLabel) this.effectText.setBackgroundColor(this.currentPhase ? '#c82d68dd' : '#286fc0dd');
    else if (jumpLabel) this.effectText.setBackgroundColor('#b06c20dd');
    else this.effectText.setBackgroundColor('#d72f3bdd');
    const grounded = this.gravityDirection > 0
      ? this.player.body.blocked.down || this.player.body.touching.down
      : this.player.body.blocked.up || this.player.body.touching.up;
    if (grounded) this.coyoteTime = 100;
    else this.coyoteTime = Math.max(0, this.coyoteTime - delta);
    if (this.level.movementMode === 'ice') {
      const direction = Number(right) - Number(left);
      this.player.setAccelerationX(direction * 920).setDragX(direction ? 0 : 70).setMaxVelocity(455, 1150);
      if (direction) this.player.setFlipX(direction < 0);
    } else {
      if (left === right) this.player.setVelocityX(Phaser.Math.Linear(this.player.body.velocity.x, 0, grounded ? .22 : .06));
      else { this.player.setVelocityX(left ? -330 : 330); this.player.setFlipX(left); }
    }

    const keyboardJump = Phaser.Input.Keyboard.JustDown(this.keys.up) || Phaser.Input.Keyboard.JustDown(this.keys.w) || Phaser.Input.Keyboard.JustDown(this.keys.space);
    if (this.level.flappy) {
      if (keyboardJump || touch.jumpPressed) this.player.setVelocityY(-420);
    } else {
      if (keyboardJump || touch.jumpPressed) this.jumpBuffer = 120;
      else this.jumpBuffer = Math.max(0, this.jumpBuffer - delta);

      if (this.jumpBuffer > 0 && this.coyoteTime > 0) {
        this.togglePhase();
        const power = this.level.jumpPowers?.[this.jumpPowerIndex] ?? 810;
        this.player.setVelocityY(-power * this.gravityDirection);
        if (this.level.jumpPowers) this.jumpPowerIndex = (this.jumpPowerIndex + 1) % this.level.jumpPowers.length;
        this.jumpBuffer = 0;
        this.coyoteTime = 0;
      }
    }
    touch.jumpPressed = false;

    for (const spike of this.spikes.getChildren()) {
      if (spike.getData('activated')) continue;
      const trigger = spike.getData('trigger');
      const reverse = spike.getData('reverse');
      const shouldActivate = reverse
        ? this.player.x < trigger && this.player.x > spike.x - 180
        : this.player.x > trigger;
      if (shouldActivate) this.activateSpike(spike);
    }
    for (const saw of this.saws.getChildren()) saw.rotation += delta * .009;
    this.updateWarpLock();
    if (this.level.wind && this.player.x > this.level.wind.trigger) {
      const windVelocity = this.level.wind.force * 60;
      const velocity = left === right
        ? Phaser.Math.Linear(this.player.body.velocity.x, windVelocity, .18)
        : this.player.body.velocity.x + windVelocity;
      this.player.setVelocityX(Phaser.Math.Clamp(velocity, -600, 600));
    }
    this.updateBlackHole(delta);
    this.updateElevator(delta);
    this.updateBoss(time, delta);
    this.updateEchoes(time);
    const gravityFlip = this.level.gravityFlips?.[this.gravityFlipIndex];
    if (gravityFlip && this.player.x > gravityFlip[0]) {
      this.setGravityDirection(gravityFlip[1]);
      this.gravityFlipIndex++;
    }
    for (const wall of this.pushers.getChildren()) {
      if (!wall.getData('activated') && this.player.x > wall.getData('trigger')) {
        wall.setData('activated', true);
        wall.setVelocityX(wall.getData('speed'));
      }
    }
    for (const block of this.droppers.getChildren()) {
      const trigger = block.getData('trigger');
      if (typeof trigger === 'number' && this.player.x > trigger) this.activateDropper(block);
    }
    for (const turret of this.turrets) {
      if (this.player.x > turret.trigger && time >= turret.nextShot) {
        this.fireTurret(turret);
        turret.nextShot = time + turret.interval;
      }
    }
    const rain = this.level.bombRain;
    if (rain && this.player.x > rain.trigger && time >= this.nextBomb) {
      this.spawnBomb();
      this.nextBomb = time + rain.interval;
    }
    const doorMove = this.level.doorMoves?.[this.doorMoveIndex];
    if (doorMove && !this.doorMoving && this.player.x > doorMove[0]) this.moveDoor(doorMove[1], doorMove[2]);
    if (this.level.wraparound) {
      const halfWidth = this.player.displayWidth / 2;
      if (this.player.x >= this.level.width - halfWidth) {
        this.player.setX(halfWidth + 2);
        this.player.body.updateFromGameObject();
        this.cameras.main.setScroll(0, 0);
      } else if (this.player.x <= halfWidth) {
        this.player.setX(this.level.width - halfWidth - 2);
        this.player.body.updateFromGameObject();
        this.cameras.main.setScroll(this.level.width - 1280, 0);
      }
    }
    if (this.player.y > 790 || this.player.y < -80) this.killPlayer();
    if (Phaser.Input.Keyboard.JustDown(this.keys.restart)) this.scene.restart({ levelIndex: this.levelIndex, deaths: this.deaths });
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#ded9ce',
  physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: false, pixelArt: true },
  scene: GameScene
});
