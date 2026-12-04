// Smooth a remote player's pose toward the latest network sample (world x/z).
export function smoothRemote(pose, target, dt) {
  const alpha = 1 - Math.exp(-12 * dt), teleport = Math.hypot(pose.x - target.x, pose.z - target.z) > 80;
  pose.x = teleport ? target.x : pose.x + (target.x - pose.x) * alpha;
  pose.z = teleport ? target.z : pose.z + (target.z - pose.z) * alpha;
  const delta = Math.atan2(Math.sin(target.heading - pose.heading), Math.cos(target.heading - pose.heading));
  pose.heading = teleport ? target.heading : pose.heading + delta * alpha;
  pose.steer += (Number(target.steer || 0) - pose.steer) * alpha;
  return pose;
}
