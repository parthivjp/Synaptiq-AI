import * as conversationService from "./service.js";

export async function list(req, res) {
  res.json(await conversationService.listConversations(req.user.id, req.validated.query));
}

export async function create(req, res) {
  const conversation = await conversationService.createConversation(req.user.id, req.validated.body);
  res.status(201).json({ conversation });
}

export async function get(req, res) {
  const conversation = await conversationService.getConversation(req.user.id, req.validated.params.id);
  res.json({ conversation });
}

export async function rename(req, res) {
  const conversation = await conversationService.renameConversation(
    req.user.id,
    req.validated.params.id,
    req.validated.body.title,
  );
  res.json({ conversation });
}

export async function remove(req, res) {
  await conversationService.deleteConversation(req.user.id, req.validated.params.id);
  res.status(204).end();
}

export async function listMessages(req, res) {
  const result = await conversationService.listMessages(
    req.user.id,
    req.validated.params.id,
    req.validated.query,
  );
  res.json(result);
}

export async function createMessage(req, res) {
  const result = await conversationService.createMessage(
    req.user.id,
    req.validated.params.id,
    req.validated.body.content,
  );
  res.status(201).json(result);
}
