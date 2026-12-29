import { app } from './app'
import { logError } from './log-error'
import { generateObligationInstances, obligationGenerationPeriod } from './obligations'

export default {
  fetch: (request: Request, env: Env, context: ExecutionContext) =>
    app.fetch(request, env, context),
  scheduled(controller: ScheduledController, env: Env, context: ExecutionContext) {
    context.waitUntil(
      generateObligationInstances(
        env.DB,
        obligationGenerationPeriod(controller.scheduledTime),
      ).catch((error: unknown) => {
        logError('Scheduled obligation generation', error)
        // Marks the run as failed. Cloudflare logs this error, so it carries no details.
        throw new Error('Scheduled obligation generation failed')
      }),
    )
  },
}
