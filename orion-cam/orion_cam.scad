// ORION-CAM: Gehaeuse fuer ESP32-CAM (AI-Thinker) mit USB-C-Versorgung
// Stil: Raumpatrouille Orion. Diskus im Kardanring auf Strudel-Sockel.
// Alle Masse in mm. Teil waehlen: part = "rear" | "front" | "yoke" | "base" | "assembly"

part = "assembly";

/* ---------- Gemessene Bauteile (hier anpassen) ---------- */
board_l   = 40.1;   // Laenge ESP32-CAM
board_w   = 27.2;   // Breite
board_h   = 18.7;   // Gesamthoehe: Stiftspitzen bis Linsenoberkante
lens_edge = 9.5;    // Linsenmitte ab Kante am SD-Karten-Ende
pin_row   = 22.86;  // Abstand der beiden Stiftleisten

usb_w        = 13.0; // USB-C-Breakout: Breite der Platine
usb_l        = 10.0; // Tiefe der Platine (in Steckrichtung)
usb_t        = 1.6;  // Dicke der Platine
usb_overhang = 1.0;  // so weit ragt die Buchse ueber die Platinenkante
usb_conn_w   = 9.0;  // Buchse Breite
usb_conn_h   = 3.3;  // Buchse Hoehe

/* ---------- Gehaeuse ---------- */
clr  = 0.3;
wall = 2.0;
r_body = 39;  r_rim = 45;  r_in = 36;  r_in_front = 34.6;
chamf  = 3;
h_rear = 18;  h_front = 11.5;
total  = h_rear + h_front;
cavity = total - 2*wall;
bed    = cavity - (board_h + 0.6);     // Hoehe der Auflageschienen unter den Stiften
pivot_z = h_rear - 3.5;
flat_x  = 44.8;
boss = [[29.5, 0], [-29.5, 0], [20.8, 20.8], [-20.8, 20.8]];
usb_y = 24;                              // Lage der stehenden USB-Platine
y_sd  = lens_edge + clr;                 // Platinenkante SD-Ende
y_ant = lens_edge - board_l - clr;       // Platinenkante Antennen-Ende
x_b   = board_w/2 + clr;

yoke_ri = 46.5; yoke_ro = 54; yoke_t = 12;
base_r = 50; base_h = 10; tenon_w = 30; tenon_l = 12;

$fn = 96;

module profile(z1, top) {
  polygon([[0,0],[r_body-chamf,0],[r_body,chamf],[r_body,z1],
           [r_rim,z1+r_rim-r_body],[r_rim,top],[0,top]]);
}
module shell(z1, top, rin) {
  difference() {
    rotate_extrude() profile(z1, top);
    rotate_extrude() polygon([[0,wall],[rin-1.5,wall],[rin,wall+1.5],[rin,top+1],[0,top+1]]);
    for (s=[-1,1]) translate([s*(flat_x+10), 0, 0]) cube([20, 30, 100], center=true); // Auflageflaechen Drehpunkt
  }
}
module box(x0,x1,y0,y1,z0,z1) { translate([x0,y0,z0]) cube([x1-x0,y1-y0,z1-z0]); }

/* ---------- Rueckschale (Druck: Rueckseite auf dem Bett) ---------- */
module rear() {
  difference() {
    union() {
      shell(5, h_rear, r_in);
      // Auflageschienen fuer die Stiftspitzen
      for (s=[-1,1]) box(s*pin_row/2-2, s*pin_row/2+2, y_ant, y_sd, wall-0.01, wall+bed);
      // seitliche Fuehrungen und Endanschlaege
      for (s=[-1,1]) for (y=[[y_ant+4, y_ant+12],[y_sd-11, y_sd-3]])
        box(min(s*x_b, s*(x_b+1.5)), max(s*x_b, s*(x_b+1.5)), y[0], y[1], wall-0.01, h_rear);
      box(-6, 6, y_sd, y_sd+1.5, wall-0.01, h_rear);
      box(-6, 6, y_ant-1.5, y_ant, wall-0.01, h_rear);
      // Schraubdome
      for (b=boss) translate([b[0],b[1],wall-0.01]) cylinder(d=9, h=h_rear-wall+0.01);
      // Halter fuer die stehende USB-C-Platine
      for (s=[-1,1]) box(min(s*(usb_w/2-1.2), s*(usb_w/2+2.2)), max(s*(usb_w/2-1.2), s*(usb_w/2+2.2)),
                         usb_y-2.6, usb_y+2.6, wall-0.01, wall+usb_l);
    }
    // Schraubloecher M3 mit Kopfsenkung von hinten
    for (b=boss) translate([b[0],b[1],-1]) { cylinder(d=3.4, h=h_rear+2); cylinder(d=6.4, h=7); }
    // Schlitz fuer die USB-Platine
    box(-usb_w/2-0.25, usb_w/2+0.25, usb_y-usb_t/2-0.15, usb_y+usb_t/2+0.15, wall, wall+usb_l+1);
    // Buchsendurchbruch und Mulde fuer den Stecker
    usb_cy = usb_y + usb_t/2 + usb_conn_h/2;
    translate([0, usb_cy, 0]) {
      cube([usb_conn_w+0.5, usb_conn_h+0.4, 3*wall], center=true);
      translate([0,0,-1]) linear_extrude(1 + wall - usb_overhang)
        offset(r=2) square([12.8-4, 7.2-4], center=true);
    }
    // Drehpunkt-Bohrungen (M3 schneidet sich selbst ein)
    for (s=[-1,1]) translate([s*(r_rim+1), 0, pivot_z]) rotate([0, -s*90, 0]) cylinder(d=2.7, h=8.4);
    // Lueftungsschlitze unter der Platine
    for (y=[y_ant+6 : 5 : y_ant+26]) translate([0, y, 0]) cube([13, 2, 3*wall], center=true);
  }
}

/* ---------- Frontschale (Druck: Sichtseite auf dem Bett) ---------- */
module front_grooves() {
  for (r=[11, 24]) difference() { circle(r=r+0.6); circle(r=r-0.6); }
  for (a=[0:15:359]) rotate(a) translate([27, -0.6]) square([6, 1.2]);
}
module front() {
  rib_top = total - (wall + usb_l) - 0.3;
  difference() {
    union() {
      shell(4, h_front, r_in_front);
      for (b=boss) translate([b[0],b[1],wall-0.01]) cylinder(d=7.5, h=h_front-wall+0.01);
      // Passrand, greift in die Rueckschale
      translate([0,0,h_front-0.01]) difference() {
        cylinder(r=35.75, h=1.5); translate([0,0,-1]) cylinder(r=r_in_front, h=4); }
      // Niederhalter fuer die USB-Platine
      // (zwei Zinken an den Platinenecken, die Mitte bleibt frei fuer die Loetstellen)
      for (s=[-1,1]) {
        box(min(s*(usb_w/2-3), s*(usb_w/2-0.5)), max(s*(usb_w/2-3), s*(usb_w/2-0.5)), usb_y-1.2, usb_y+1.2, wall-0.01, rib_top);
        box(min(s*(usb_w/2-3), s*(usb_w/2-0.5)), max(s*(usb_w/2-3), s*(usb_w/2-0.5)), usb_y-7, usb_y+1.2, wall-0.01, h_front);
      }
    }
    for (b=boss) translate([b[0],b[1],h_front-9]) cylinder(d=2.7, h=10);
    // Linsenoeffnung mit Trichter
    translate([0,0,-1]) cylinder(d=7.5, h=wall+2);
    translate([0,0,-0.01]) cylinder(d1=7.5+2*wall, d2=7.5, h=wall);
    // Zierringe und Segmentstriche
    translate([0,0,-0.01]) linear_extrude(0.6) front_grooves();
  }
}

/* ---------- Kardanring (Druck: flach liegend) ---------- */
module yoke() {
  difference() {
    linear_extrude(yoke_t, center=true) union() {
      intersection() {
        difference() { circle(r=yoke_ro, $fn=160); circle(r=yoke_ri, $fn=160); }
        translate([-100,-100]) square([200, 106]);
      }
      for (s=[-1,1]) translate([s*46.5, 0]) square([3, 11], center=true);
      translate([-tenon_w/2, -yoke_ro-tenon_l]) square([tenon_w, tenon_l+5]);
    }
    for (s=[-1,1]) translate([s*40, 0, 0]) rotate([0, s*90, 0]) {
      cylinder(d=3.4, h=20);
      translate([0,0,yoke_ro-40-3.2]) cylinder(d=6.6, h=10);
    }
  }
}

/* ---------- Sockel mit Strudel (Druck: Unterseite auf dem Bett) ---------- */
module whirl() {
  for (k=[0:2]) rotate(k*120)
    for (i=[0:39]) hull() {
      for (j=[i,i+1]) rotate(j*7) translate([21 + j*0.6, 0]) circle(d=1.6, $fn=12);
    }
}
module base() {
  difference() {
    rotate_extrude($fn=160) polygon([[0,0],[base_r,0],[base_r,base_h-3],[base_r-3,base_h],[0,base_h]]);
    cube([tenon_w+0.4, yoke_t+0.4, 3*base_h], center=true);
    translate([0,0,base_h-0.8]) linear_extrude(1) whirl();
    for (s=[-1,1]) translate([s*36, 0, -1]) {            // Befestigung im Schrank
      cylinder(d=4.2, h=base_h+2);
      translate([0,0,base_h-2.2]) cylinder(d1=4.2, d2=9, h=3.3);
    }
  }
}

/* ---------- Zusammenbau (nur Ansicht) ---------- */
module assembly(tilt=25) {
  h = yoke_ro + tenon_l - base_h + base_h;   // Hoehe Drehpunkt ueber Tischflaeche
  color("gainsboro") base();
  translate([0, 0, h]) rotate([90,0,0]) color("dimgray") yoke();
  translate([0, 0, h]) rotate([-tilt,0,0]) rotate([90,0,0]) translate([0,0,-pivot_z]) {
    color("silver") rear();
    color("whitesmoke") translate([0,0,total]) rotate([0,180,0]) front();
  }
}

if (part == "rear")  rear();
if (part == "front") front();
if (part == "yoke")  yoke();
if (part == "base")  base();
if (part == "assembly") assembly();
if (part == "check") intersection() { rear(); translate([0,0,total]) rotate([0,180,0]) front(); }
if (part == "checkboard") intersection() {   // Platinen-Huellquader gegen beide Schalen
  union() { rear(); translate([0,0,total]) rotate([0,180,0]) front(); }
  translate([-board_w/2, lens_edge-board_l, wall+bed+0.05]) cube([board_w, board_l, board_h]);
}
