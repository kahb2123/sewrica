DROP PROCEDURE IF EXISTS add_sewrica_performance_index_if_missing;

DELIMITER //
CREATE PROCEDURE add_sewrica_performance_index_if_missing(
  IN p_table_name VARCHAR(64),
  IN p_column_name VARCHAR(64),
  IN p_index_name VARCHAR(64)
)
BEGIN
  DECLARE existing_index_count INT DEFAULT 0;

  SELECT COUNT(*) INTO existing_index_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = p_table_name
    AND column_name = p_column_name
    AND seq_in_index = 1;

  IF existing_index_count = 0 THEN
    SET @performance_index_sql = CONCAT(
      'CREATE INDEX `', p_index_name, '` ON `', p_table_name,
      '` (`', p_column_name, '`)'
    );
    PREPARE performance_index_statement FROM @performance_index_sql;
    EXECUTE performance_index_statement;
    DEALLOCATE PREPARE performance_index_statement;
  END IF;
END//
DELIMITER ;

CALL add_sewrica_performance_index_if_missing('orders', 'created_at', 'idx_perf_orders_created_at');
CALL add_sewrica_performance_index_if_missing('orders', 'status', 'idx_perf_orders_status');
CALL add_sewrica_performance_index_if_missing('orders', 'payment_status', 'idx_perf_orders_payment_status');
CALL add_sewrica_performance_index_if_missing('orders', 'waiter_completed_at', 'idx_perf_orders_waiter_completed_at');
CALL add_sewrica_performance_index_if_missing('order_items', 'order_id', 'idx_perf_order_items_order');
CALL add_sewrica_performance_index_if_missing('order_items', 'menu_item_id', 'idx_perf_order_items_menu_item');
CALL add_sewrica_performance_index_if_missing('financial_transactions', 'created_at', 'idx_perf_financial_created_at');

DROP PROCEDURE add_sewrica_performance_index_if_missing;
