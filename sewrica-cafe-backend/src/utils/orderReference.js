const referenceIdExpression = (field) => ({
  $ifNull: [`$${field}._id`, `$${field}`]
});

const referenceIdClauses = (field, id) => {
  const candidates = [id, String(id)].filter((value) => value !== null && value !== undefined);
  const uniqueCandidates = candidates.filter((value, index) =>
    candidates.findIndex((candidate) => candidate === value) === index
  );

  return uniqueCandidates.flatMap((candidate) => [
    { [field]: candidate },
    { [`${field}._id`]: candidate }
  ]);
};

const referenceIdMatch = (field, id) => ({
  $or: referenceIdClauses(field, id)
});

module.exports = {
  referenceIdExpression,
  referenceIdClauses,
  referenceIdMatch
};
