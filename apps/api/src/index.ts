import { app } from './app'
import { generateObligationInstances, obligationGenerationPeriod } from './obligations'

export default {
  fetch: (request: Request, env: Env, context: ExecutionContext) =>
    app.fetch(request, env, context),
  scheduled(controller: ScheduledController, env: Env, context: ExecutionContext) {
    context.waitUntil(
      generateObligationInstances(env.DB, obligationGenerationPeriod(controller.scheduledTime)),
    )
  },
}
