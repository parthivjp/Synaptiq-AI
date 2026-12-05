import { User } from "../auth/model.js";
import { Conversation, Message } from "../conversations/model.js";
import { Feedback } from "../feedback/model.js";

export async function getAnalytics(days) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [users, conversations, messages, daily, responseStats, feedback] = await Promise.all([
    User.countDocuments(),
    Conversation.countDocuments(),
    Message.countDocuments(),
    Message.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          messageCount: { $sum: 1 },
          activeUserIds: { $addToSet: "$userId" },
          inputTokens: { $sum: "$tokenUsage.input" },
          outputTokens: { $sum: "$tokenUsage.output" },
        },
      },
      {
        $project: {
          _id: 0,
          date: "$_id",
          messageCount: 1,
          activeUsers: { $size: "$activeUserIds" },
          inputTokens: 1,
          outputTokens: 1,
        },
      },
      { $sort: { date: 1 } },
    ]),
    Message.aggregate([
      { $match: { role: "assistant", createdAt: { $gte: since } } },
      { $group: { _id: null, averageResponseTimeMs: { $avg: "$responseTimeMs" } } },
    ]),
    Feedback.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
    ]),
  ]);

  const tokenUsage = daily.reduce(
    (totals, day) => ({
      input: totals.input + day.inputTokens,
      output: totals.output + day.outputTokens,
    }),
    { input: 0, output: 0 },
  );
  const ratings = feedback.reduce((result, item) => ({ ...result, [item._id]: item.count }), {
    up: 0,
    down: 0,
  });

  return {
    periodDays: days,
    totals: {
      users,
      conversations,
      messages,
      averageResponseTimeMs: Math.round(responseStats[0]?.averageResponseTimeMs ?? 0),
      tokenUsage,
    },
    daily,
    ratings,
  };
}
