/* State of Hockey — menu background scene.
   'skate': cartoon players skating toward the camera through ice spray (title screen).
   'pose' : selected players lined up as animated 3D "cards" (team select, locker room). */
(function (root) {
  'use strict';
  const SOH = root.SOH = root.SOH || {};
  const T = root.THREE;

  class Showroom {
    constructor(renderer) {
      this.r = renderer;
      this.scene = new T.Scene();
      this.scene.background = new T.Color('#0c1016');
      this.scene.fog = new T.Fog('#0c1016', 18, 60);
      this.cam = new T.PerspectiveCamera(40, 2, 0.1, 200);
      this.t = 0; this.mode = 'skate'; this.players = [];
      this.scene.add(new T.HemisphereLight(0xffffff, 0x334455, 0.8));
      const key = new T.DirectionalLight(0xffffff, 0.9); key.position.set(4, 10, 8); this.scene.add(key);
      const rim = new T.DirectionalLight(0xff4060, 0.6); rim.position.set(-6, 4, -8); this.scene.add(rim);
      // ice
      const tex = SOH.Models.canvasTex(512, 1024, (g, w, h) => {
        g.fillStyle = '#e9f3fa'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c8102e'; g.fillRect(0, h * 0.5 - 8, w, 16);
        g.fillStyle = '#1d4ed8'; g.fillRect(0, h * 0.22 - 8, w, 16); g.fillRect(0, h * 0.78 - 8, w, 16);
        g.strokeStyle = '#1d4ed8'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, 110, 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 0.06; g.strokeStyle = '#46708f';
        for (let i = 0; i < 300; i++) { g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + Math.random() * 60 - 30, y + Math.random() * 80); g.stroke(); }
      });
      tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1, 2);
      this.iceTex = tex;
      const ice = new T.Mesh(new T.PlaneGeometry(40, 120), new T.MeshPhongMaterial({ map: tex, color: 0xd5e2ec, shininess: 120, specular: 0x667788 }));
      ice.rotation.x = -Math.PI / 2; ice.position.z = -40; this.scene.add(ice);
      // arena lights in the distance
      const g = new T.BufferGeometry(), pts = [];
      for (let i = 0; i < 260; i++) pts.push((Math.random() - 0.5) * 70, 4 + Math.random() * 18, -45 - Math.random() * 20);
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      this.scene.add(new T.Points(g, new T.PointsMaterial({ color: 0xfff1c1, size: 0.35, transparent: true, opacity: 0.8 })));
      for (const x of [-12, 12]) { const b = new T.Mesh(new T.BoxGeometry(0.4, 1.1, 120), new T.MeshLambertMaterial({ color: 0xf5f5f5 })); b.position.set(x, 0.55, -40); this.scene.add(b); const k = new T.Mesh(new T.BoxGeometry(0.42, 0.18, 120), new T.MeshLambertMaterial({ color: 0xf2c230 })); k.position.set(x, 0.09, -40); this.scene.add(k); }
      this.particles = new SOH.Models.Particles(this.scene, 500);
      this.group = new T.Group(); this.scene.add(this.group);
    }

    setPlayers(list, mode) {
      this.mode = mode || this.mode;
      for (const p of this.players) this.group.remove(p.mesh);
      this.players = list.map((d, i) => {
        const mesh = SOH.Models.makeSkater(d.player, d.team, d.kit || 'home', d.opts || {});
        this.group.add(mesh);
        const p = { mesh, parts: mesh.userData.parts, i, z: -4 - i * 8, x: (i - (list.length - 1) / 2) * 2.6, stride: Math.random() * 6, d };
        SOH.Models.setExpression(p.parts, i % 2 ? 'focus' : 'happy');
        return p;
      });
    }

    update(dt) {
      this.t += dt;
      const aspect = this.cam.aspect;
      if (this.mode === 'skate') {
        this.cam.position.set(Math.sin(this.t * 0.2) * 0.8, 2.6, 9);
        this.cam.lookAt(0, 1.6, -6);
        for (const p of this.players) {
          p.z += dt * 9;
          if (p.z > 7) p.z = -26 - Math.random() * 4;
          const sway = Math.sin(this.t * 1.3 + p.i * 2) * 1.6;
          p.mesh.position.set(p.x * 0.8 + sway * 0.6 + (aspect > 1.3 ? 5 : 0), 0, p.z);
          p.mesh.rotation.y = Math.cos(this.t * 1.3 + p.i * 2) * 0.25;
          this.animate(p, dt, 9);
          if (Math.random() < 0.6) this.particles.emit(p.mesh.position.x + (Math.random() - 0.5) * 0.6, 0.1, p.z - 0.3, (Math.random() - 0.5) * 3, Math.random() * 2.5, -2 - Math.random() * 2, '#f2fbff', 0.6, 8);
          p.parts.shadow.visible = true;
        }
        this.iceTex.offset.y = (this.iceTex.offset.y - dt * 0.15) % 1;
      } else {
        const off = aspect > 1.3 ? 4.2 : 0;
        this.cam.position.set(0, 2.2, 11.5);
        this.cam.lookAt(aspect > 1.3 ? 2.6 : 0, 1.35, 0);
        const n = this.players.length;
        for (const p of this.players) {
          const x = off + (p.i - (n - 1) / 2) * (n > 3 ? 2.0 : 2.5);
          p.mesh.position.set(x, Math.abs(Math.sin(this.t * 2 + p.i)) * 0.08, 0.5 * Math.abs(p.i - (n - 1) / 2) * -1);
          p.mesh.rotation.y = Math.sin(this.t * 0.7 + p.i) * 0.5;
          this.animate(p, dt, 0.5);
          p.parts.stickPivot.rotation.x = Math.sin(this.t * 2 + p.i) * 0.15;
        }
      }
      if (Math.random() < 0.3) this.particles.emit((Math.random() - 0.5) * 20, 8, -Math.random() * 20, 0, -1, 0, '#ffffff', 6, 0.2);
      this.particles.update(dt);
    }

    animate(p, dt, sp) {
      p.stride += dt * (2 + sp * 0.9);
      const st = Math.sin(p.stride) * Math.min(1, sp / 6);
      const pr = p.parts;
      pr.legs[0].rotation.z = 0.25 * st; pr.legs[1].rotation.z = 0.25 * st;
      pr.legs[0].rotation.x = -0.35 * st; pr.legs[1].rotation.x = 0.35 * st;
      pr.body.rotation.x = Math.min(0.45, sp * 0.04);
      pr.body.rotation.z = -st * 0.08;
      pr.hair.rotation.x = -Math.min(0.7, sp * 0.06) + Math.sin(this.t * 8 + p.i) * 0.06;
    }

    render() { this.r.render(this.scene, this.cam); }
    resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  }
  SOH.Showroom = Showroom;
})(window);
