const startDocumentTransaction = async (Model) => {
  const session = await Model.startSession();
  let finished = false;

  try {
    await session.connection.beginTransaction();
  } catch (error) {
    await session.endSession();
    throw error;
  }

  return {
    session,
    commit: async () => {
      await session.connection.commit();
      finished = true;
    },
    rollback: async () => {
      if (!finished) {
        await session.connection.rollback();
        finished = true;
      }
    },
    end: async () => {
      if (!finished) await session.connection.rollback();
      await session.endSession();
    }
  };
};

module.exports = startDocumentTransaction;
