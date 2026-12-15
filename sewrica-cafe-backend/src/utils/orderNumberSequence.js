const highestOrderNumberSequence = (values) => {
  let highest = 0;

  for (const value of values) {
    if (value === undefined || value === null || !/^\d+$/.test(String(value).trim())) {
      continue;
    }

    const sequence = Number(value);
    if (Number.isSafeInteger(sequence) && sequence > highest) {
      highest = sequence;
    }
  }

  return highest;
};

module.exports = { highestOrderNumberSequence };
