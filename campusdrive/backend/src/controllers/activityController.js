export function createActivityController(database) {
  return {
    async listActivities(req, res, next) {
      try {
        const rawLimit = Number(req.query.limit) || 25;
        const limit = Math.min(Math.max(rawLimit, 1), 100);

        const activities = await database.listTenantActivities(req.tenant.id, limit);

        res.json({
          success: true,
          activities: activities.map((item) => ({
            id: item.id,
            action: item.action,
            fileId: item.file_id,
            fileName: item.file_name,
            userName: item.user_name,
            userEmail: item.user_email,
            details: item.details,
            createdAt: item.created_at,
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
