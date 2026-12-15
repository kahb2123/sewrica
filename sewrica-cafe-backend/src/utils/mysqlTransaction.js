const database = require('../config/database');

const startMysqlTransaction = async () => {
  const connection = await database.getConnection();
  try {
    await connection.beginTransaction();
  } catch (error) {
    connection.release();
    throw error;
  }

  let finished = false;
  return {
    session: { connection },
    commit: async () => {
      await connection.commit();
      finished = true;
    },
    rollback: async () => {
      if (!finished) {
        await connection.rollback();
        finished = true;
      }
    },
    end: async () => {
      try {
        if (!finished) await connection.rollback();
      } finally {
        connection.release();
      }
    }
  };
};

module.exports = startMysqlTransaction;
