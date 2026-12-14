/**
 * Builds the race sounds' frame (./race-sounds.ts) from the player's race session (prompt 18
 * part B). Reads the race state only: the sounds never change the race.
 */
import { axleSlipAngles, carParamsFor } from "@game/shared";
import type { RaceSession } from "../game/session.js";
import type { AudioCar, RaceAudioFrame } from "./race-sounds.js";

/** Tyres changed by each pit service (four, or the right side only on ovals). */
const SERVICE_TYRES = { four: 4, right: 2 } as const;

/** Every car's top speed, by session (each car's make sets its own in SRL GT). */
const topSpeeds = new WeakMap<RaceSession, readonly number[]>();

function topSpeedsOf(session: RaceSession): readonly number[] {
  let speeds = topSpeeds.get(session);
  if (!speeds) {
    speeds = session.race.cars.map(
      (_, i) => carParamsFor(session.config, i, session.params).topSpeed,
    );
    topSpeeds.set(session, speeds);
  }
  return speeds;
}

/**
 * The frame the race sounds need: every car's position and speed, the player's throttle and
 * steering of the last step (`input`), slips, surface, contacts, draft, lap distance and the
 * pit lane.
 */
export function raceAudioFrame(
  session: RaceSession,
  input: { readonly steer: number; readonly throttle: number },
): RaceAudioFrame {
  const speeds = topSpeedsOf(session);
  const makes = session.config.makes;
  const carClass = session.config.carClass;
  const cars: AudioCar[] = session.race.cars.map((rc, i) => {
    const c = rc.car;
    const car = {
      x: c.x,
      y: c.y,
      vx: c.vx,
      vy: c.vy,
      heading: c.heading,
      speed: c.speed,
      carClass,
      make: makes?.[i],
      topSpeed: speeds[i] ?? 80,
    };
    return i === session.playerIndex ? { ...car, throttle: input.throttle } : car;
  });
  const hud = session.hud();
  const me = session.current;
  const player = session.player;
  const pit = hud.pit;
  return {
    cars,
    player: session.playerIndex,
    countdown: hud.countdown,
    finished: player.finished,
    slip: axleSlipAngles(me, session.playerParams, input.steer),
    wheelSlip: me.wheelSlip,
    surface: me.surface,
    wallContact: me.wallContact,
    contacts: player.contacts,
    draft: player.draft,
    lapDistance: player.point.s,
    trackLength: session.track.length,
    limiter: pit.limiter,
    service:
      pit.serviceLeft > 0
        ? { left: pit.serviceLeft, total: pit.serviceTotal, tyres: SERVICE_TYRES[pit.service] }
        : undefined,
  };
}
