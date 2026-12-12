// Loaded only in the isolated benchmark server.
import fs from 'node:fs';
import {monitorEventLoopDelay} from 'node:perf_hooks';
const lag = monitorEventLoopDelay();
lag.enable();
process.once('SIGTERM', () => {
  const {userCPUTime,systemCPUTime,maxRSS} = process.resourceUsage();
  fs.writeFileSync(process.env.PERF_USAGE_FILE,JSON.stringify({
    cpuMs:Math.round((userCPUTime+systemCPUTime)/1000),
    peakRssKiB:maxRSS,loopDelayP95Ms:Math.round(lag.percentile(95)/1e6),
  }));
});
