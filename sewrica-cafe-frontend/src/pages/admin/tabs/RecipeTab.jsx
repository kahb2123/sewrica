import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import {
  recipeService,
  ingredientService,
  uomService,
  menuService
} from '../../../services/api';
import {
  createDemoId,
  getDemoSupplyChainData,
  updateDemoSupplyChainData
} from '../../../services/supplyChainDemo';
import './StockTab.css';

const currency = new Intl.NumberFormat('en-ET', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const INGREDIENT_UNIT_ALIASES = {
  piece: ['piece', 'pieces', 'pc', 'pcs', 'each', 'ea'],
  kg: ['kg', 'kgs', 'kilogram', 'kilograms'],
  g: ['g', 'gram', 'grams'],
  liter: ['liter', 'liters', 'litre', 'litres', 'l'],
  ml: ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres'],
  pack: ['pack', 'packs'],
  box: ['box', 'boxes']
};
const INGREDIENT_UNIT_DEFINITIONS = {
  piece: { name: 'Piece', abbreviation: 'PIECE', type: 'count', baseUnit: 'piece', conversionFactor: 1 },
  kg: { name: 'Kilogram', abbreviation: 'KG', type: 'weight', baseUnit: 'g', conversionFactor: 1000 },
  g: { name: 'Gram', abbreviation: 'G', type: 'weight', baseUnit: 'g', conversionFactor: 1 },
  liter: { name: 'Liter', abbreviation: 'LITER', type: 'volume', baseUnit: 'ml', conversionFactor: 1000 },
  ml: { name: 'Milliliter', abbreviation: 'ML', type: 'volume', baseUnit: 'ml', conversionFactor: 1 },
  pack: { name: 'Pack', abbreviation: 'PACK', type: 'count', baseUnit: 'piece', conversionFactor: 1 },
  box: { name: 'Box', abbreviation: 'BOX', type: 'count', baseUnit: 'piece', conversionFactor: 1 }
};

const findUnitForIngredient = (ingredientUnit, units) => {
  const normalizedUnit = String(ingredientUnit || '').trim().toLowerCase();
  const aliases = INGREDIENT_UNIT_ALIASES[normalizedUnit] || [normalizedUnit];
  return units.find(unit =>
    [unit.abbreviation, unit.name].some(value =>
      aliases.includes(String(value || '').trim().toLowerCase())
    )
  );
};

const RecipeTab = ({ readOnly = false, demoMode = false }) => {
  const { user } = useAuth();
  const [recipes, setRecipes] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [uoms, setUoms] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [addingUnitRow, setAddingUnitRow] = useState(null);
  const [editingRecipeId, setEditingRecipeId] = useState(null);
  const [newRecipe, setNewRecipe] = useState({
    menuItem: '', category: 'other', prepTime: '', preparationYield: '1',
    portionSize: '1 portion', instructions: '', items: []
  });
  const [activeView, setActiveView] = useState('list');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      if (demoMode) {
        const demoData = getDemoSupplyChainData();
        setRecipes(demoData.recipes);
        setIngredients(demoData.ingredients);
        setUoms(demoData.uoms);
        setMenuItems(demoData.menuItems);
        setLoading(false);
        return;
      }
      const [recipeRes, ingredientRes, uomRes, menuRes] = await Promise.all([
        recipeService.getAll(),
        ingredientService.getAll(),
        uomService.getAll(),
        menuService.getAllItems({ includeUnavailable: true })
      ]);
      setRecipes(recipeRes.data || []);
      setIngredients(ingredientRes.data || []);
      setUoms(uomRes.data || []);
      setMenuItems(menuRes.data || menuRes.data || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load recipes');
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { loadData(); }, [loadData]);

  const menuItemById = useMemo(
    () => Object.fromEntries(menuItems.map(m => [m._id, m])),
    [menuItems]
  );
  const addRecipeItem = () => {
    setNewRecipe(prev => ({
      ...prev,
      items: [...prev.items, { ingredient: '', ingredientName: '', unit: '', quantity: '', notes: '' }]
    }));
  };

  const removeRecipeItem = (index) => {
    setNewRecipe(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const updateRecipeItemField = (index, field, value) => {
    setNewRecipe(prev => ({
      ...prev,
      items: prev.items.map((item, i) => i === index ? { ...item, [field]: value } : item)
    }));
  };

  const editRecipe = (recipe) => {
    setEditingRecipeId(recipe._id);
    setNewRecipe({
      menuItem: String(recipe.menuItem?._id || recipe.menuItem || ''),
      category: recipe.category || 'other',
      prepTime: recipe.prepTime || '',
      preparationYield: String(recipe.preparationYield || 1),
      portionSize: recipe.portionSize || '1 portion',
      instructions: recipe.instructions || '',
      items: (recipe.items || []).map(item => ({
        ingredient: String(item.ingredient?._id || item.ingredient || ''),
        ingredientName: item.ingredientName || item.ingredient?.name || '',
        unit: String(item.unit?._id || item.unit || ''),
        quantity: String(item.quantity ?? ''),
        notes: item.notes || ''
      }))
    });
    setActiveView('edit');
  };

  const cancelRecipeForm = () => {
    if (editingRecipeId) {
      setNewRecipe({
        menuItem: '', category: 'other', prepTime: '', preparationYield: '1',
        portionSize: '1 portion', instructions: '', items: []
      });
    }
    setEditingRecipeId(null);
    setActiveView('list');
  };

  const addUnitForIngredient = async (index) => {
    const item = newRecipe.items[index];
    const ingredient = ingredients.find(i => i._id === item?.ingredient);
    const unitKey = String(ingredient?.unit || '').trim().toLowerCase();
    const definition = INGREDIENT_UNIT_DEFINITIONS[unitKey];
    if (!ingredient || !definition) {
      toast.error('Select an ingredient with a supported unit before adding a unit of measure');
      return;
    }

    setAddingUnitRow(index);
    try {
      if (demoMode) {
        const existingUnit = findUnitForIngredient(ingredient.unit, uoms);
        if (existingUnit) {
          updateRecipeItemField(index, 'unit', existingUnit._id);
          toast.success(`${existingUnit.name} selected from demo units`);
          return;
        }
        const demoUnit = { _id: createDemoId('uom'), ...definition };
        const demoData = updateDemoSupplyChainData((data) => {
          data.uoms.push(demoUnit);
          return data;
        });
        setUoms(demoData.uoms);
        updateRecipeItemField(index, 'unit', demoUnit._id);
        toast.success(`${demoUnit.name} added to demo units`);
        return;
      }
      const response = await uomService.create({ ...definition, isSystem: true });
      if (!response.data?._id) {
        throw new Error('The unit was created but the server did not return its details');
      }
      setUoms(current => [...current, response.data]);
      updateRecipeItemField(index, 'unit', response.data._id);
      toast.success(`${response.data.name} added and selected`);
    } catch (error) {
      if (error.message === 'Unit of measure already exists') {
        try {
          const response = await uomService.getAll();
          const availableUnits = response.data || [];
          const existingUnit = findUnitForIngredient(ingredient.unit, availableUnits);
          setUoms(availableUnits);
          if (existingUnit) {
            updateRecipeItemField(index, 'unit', existingUnit._id);
            toast.success(`${existingUnit.name} already exists and was selected`);
            return;
          }
        } catch (refreshError) {
          toast.error(refreshError.message || 'Failed to reload units of measure');
          return;
        }
      }
      toast.error(error.message || `Failed to add a unit for ${ingredient.name}`);
    } finally {
      setAddingUnitRow(null);
    }
  };

  const saveRecipe = async (event) => {
    event.preventDefault();
    if (readOnly) return;

    if (!newRecipe.menuItem) {
      toast.error('Select a menu item');
      return;
    }
    if (!newRecipe.items || newRecipe.items.length === 0) {
      toast.error('Add at least one ingredient');
      return;
    }

    const recipeItems = [];
    for (let i = 0; i < newRecipe.items.length; i++) {
      const item = newRecipe.items[i];
      const row = i + 1;
      if (!item.ingredient) {
        toast.error(`Ingredient row ${row}: please select an ingredient`);
        return;
      }
      if (!item.unit) {
        toast.error(`Ingredient row ${row}: unit of measure is missing`);
        return;
      }
      if (!item.quantity || Number(item.quantity) <= 0) {
        toast.error(`Ingredient row ${row}: please enter a valid quantity`);
        return;
      }
      recipeItems.push({
        ingredient: item.ingredient,
        ingredientName: item.ingredientName,
        unit: item.unit,
        quantity: Number(item.quantity),
        notes: item.notes || ''
      });
    }

    try {
      setSubmitting(true);
      const recipeData = {
        category: newRecipe.category,
        prepTime: newRecipe.prepTime,
        preparationYield: Number(newRecipe.preparationYield) || 1,
        portionSize: newRecipe.portionSize,
        instructions: newRecipe.instructions,
        items: recipeItems,
        changeReason: 'Recipe updated',
        updatedByName: user?.name || ''
      };
      let savedRecipe;
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          const menuItem = data.menuItems.find((item) => item._id === newRecipe.menuItem);
          const recipeCost = recipeItems.reduce((sum, item) => {
            const ingredient = data.ingredients.find((entry) => entry._id === item.ingredient);
            return sum + (Number(ingredient?.unitPrice) || 0) * item.quantity;
          }, 0);
          const sellingPrice = Number(menuItem?.price) || 0;
          const nextRecipe = {
            _id: editingRecipeId || createDemoId('recipe'),
            ...recipeData,
            menuItem: newRecipe.menuItem,
            menuItemName: menuItem?.name || 'Demo menu item',
            menuItemSellingPrice: sellingPrice,
            isActive: true,
            latestVersion: {
              totalRecipeCost: recipeCost,
              foodCostPercent: sellingPrice ? Number(((recipeCost / sellingPrice) * 100).toFixed(1)) : 0,
              grossProfitMarginPercent: sellingPrice ? Number((((sellingPrice - recipeCost) / sellingPrice) * 100).toFixed(1)) : 0,
              costingIssues: []
            }
          };
          data.recipes = editingRecipeId
            ? data.recipes.map((recipe) => recipe._id === editingRecipeId ? nextRecipe : recipe)
            : [nextRecipe, ...data.recipes];
          return data;
        });
        savedRecipe = demoData.recipes.find((recipe) => recipe._id === (editingRecipeId || demoData.recipes[0]._id));
      } else {
        const response = editingRecipeId
          ? await recipeService.update(editingRecipeId, recipeData)
          : await recipeService.create({
            ...recipeData,
            menuItem: newRecipe.menuItem,
            createdByName: user?.name || ''
          });
        savedRecipe = response.data;
      }
      setRecipes(current => editingRecipeId
        ? current.map(recipe => recipe._id === editingRecipeId ? savedRecipe : recipe)
        : [savedRecipe, ...current]);
      setNewRecipe({
        menuItem: '', category: 'other', prepTime: '', preparationYield: '1',
        portionSize: '1 portion', instructions: '', items: []
      });
      setEditingRecipeId(null);
      setActiveView('list');
      toast.success(demoMode
        ? 'Demo recipe saved locally'
        : editingRecipeId ? 'Recipe updated' : 'Recipe created');
      if (!demoMode) loadData();
    } catch (error) {
      toast.error(error.message || 'Failed to create recipe');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleArchive = async (id, isActive) => {
    if (readOnly) return;
    try {
      if (demoMode) {
        const demoData = updateDemoSupplyChainData((data) => {
          data.recipes = data.recipes.map((recipe) => (
            recipe._id === id ? { ...recipe, isActive: !isActive } : recipe
          ));
          return data;
        });
        setRecipes(demoData.recipes);
        toast.success(`Demo recipe ${!isActive ? 'archived' : 'restored'} locally`);
        return;
      }
      await recipeService.toggleArchive(id, !isActive);
      setRecipes(current => current.map(r =>
        r._id === id ? { ...r, isActive: !isActive } : r
      ));
      toast.success(`Recipe ${!isActive ? 'archived' : 'restored'}`);
    } catch (error) {
      toast.error(error.message || 'Failed to update recipe');
    }
  };

  if (loading) return <div className="stock-tab stock-loading">Loading recipes...</div>;

  return (
    <section className="stock-tab">
      <div className="stock-header">
        <div>
          <p className="stock-eyebrow">Recipe costing</p>
          <h1>Menu item recipes</h1>
          <p>Define ingredients and quantities for each menu item to calculate food cost and profit margin.</p>
        </div>
        {!readOnly && (
          <button className="stock-refresh" onClick={() => setActiveView('new')} type="button">
            + New recipe
          </button>
        )}
      </div>

      {activeView === 'new' || activeView === 'edit' ? (
        <div className="stock-form-card">
          <h2>{editingRecipeId ? 'Edit recipe' : 'Create recipe'}</h2>
          <form onSubmit={saveRecipe}>
            <label htmlFor="recipe-menu-item">Menu item</label>
            <select
              id="recipe-menu-item"
              value={newRecipe.menuItem}
              disabled={Boolean(editingRecipeId)}
              onChange={e => setNewRecipe({ ...newRecipe, menuItem: e.target.value })}
            >
              <option value="">Select menu item</option>
              {menuItems.map(m => (
                <option key={m._id} value={m._id}>
                  {m.name} (ETB {currency.format(m.price)})
                </option>
              ))}
            </select>

            <label htmlFor="recipe-category">Category</label>
            <select
              id="recipe-category"
              value={newRecipe.category}
              onChange={e => setNewRecipe({ ...newRecipe, category: e.target.value })}
            >
              <option value="other">Other</option>
              <option value="beverages">Beverages</option>
              <option value="desserts">Desserts</option>
              <option value="traditional">Traditional</option>
              <option value="fastfood">Fast food</option>
            </select>

            <label htmlFor="recipe-yield">Total servings this recipe makes</label>
            <input
              id="recipe-yield"
              type="number"
              min="0.01"
              step="0.01"
              value={newRecipe.preparationYield}
              onChange={e => setNewRecipe({ ...newRecipe, preparationYield: e.target.value })}
              placeholder="e.g. 4"
            />

            <label htmlFor="recipe-portion">Size of one serving</label>
            <input
              id="recipe-portion"
              value={newRecipe.portionSize}
              onChange={e => setNewRecipe({ ...newRecipe, portionSize: e.target.value })}
              placeholder="e.g. 1 plate"
            />

            <label htmlFor="recipe-prep">Prep time</label>
            <input
              id="recipe-prep"
              value={newRecipe.prepTime}
              onChange={e => setNewRecipe({ ...newRecipe, prepTime: e.target.value })}
              placeholder="e.g. 15 min"
            />

            <label htmlFor="recipe-instructions">Instructions</label>
            <textarea
              id="recipe-instructions"
              value={newRecipe.instructions}
              onChange={e => setNewRecipe({ ...newRecipe, instructions: e.target.value })}
              rows={3}
            />

            <h3>Ingredients</h3>
            {newRecipe.items.map((item, index) => {
              const selectedIngredient = ingredients.find(ingredient => ingredient._id === item.ingredient);
              const matchingUnit = findUnitForIngredient(selectedIngredient?.unit, uoms);
              return (
                <div key={index} className="stock-form-row">
                  <select
                    aria-label={`Ingredient for row ${index + 1}`}
                    value={item.ingredient}
                    onChange={e => {
                      const ingredientId = e.target.value;
                      const ingredient = ingredients.find(i => i._id === ingredientId);
                      const unit = findUnitForIngredient(ingredient?.unit, uoms);
                      setNewRecipe(prev => ({
                        ...prev,
                        items: prev.items.map((recipeItem, itemIndex) => itemIndex === index
                          ? {
                            ...recipeItem,
                            ingredient: ingredientId,
                            ingredientName: ingredient?.name || '',
                            unit: unit?._id || ''
                          }
                          : recipeItem)
                      }));
                    }}
                  >
                    <option value="">Select ingredient</option>
                    {ingredients.map(ing => (
                      <option key={ing._id} value={ing._id}>{ing.name} ({ing.unit})</option>
                    ))}
                  </select>
                  <select
                    aria-label={`Unit of measure for ingredient row ${index + 1}`}
                    value={item.unit}
                    onChange={e => updateRecipeItemField(index, 'unit', e.target.value)}
                  >
                    <option value="">
                      {uoms.length === 0
                        ? 'No units available ΓÇö select an ingredient to add its unit'
                        : 'Select unit'}
                    </option>
                    {uoms.map(unit => (
                      <option key={unit._id} value={unit._id}>
                        {unit.name} ({unit.abbreviation})
                      </option>
                    ))}
                  </select>
                  {item.ingredient && !item.unit && (
                    <div className="stock-unit-help">
                      {matchingUnit
                        ? <span>Select the matching unit to continue.</span>
                        : (
                          <>
                            <span>
                              No unit is registered for {selectedIngredient?.unit || 'this ingredient'}.
                            </span>
                            <button
                              type="button"
                              onClick={() => addUnitForIngredient(index)}
                              disabled={addingUnitRow !== null}
                            >
                              {addingUnitRow === index
                                ? 'Adding unit...'
                                : `+ Add ${selectedIngredient?.unit || 'ingredient'} unit`}
                            </button>
                          </>
                        )}
                    </div>
                  )}
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.quantity}
                    onChange={e => updateRecipeItemField(index, 'quantity', e.target.value)}
                    placeholder="Qty"
                    aria-label={`Quantity for ingredient row ${index + 1}`}
                  />
                  <button type="button" onClick={() => removeRecipeItem(index)}>Remove</button>
                </div>
              );
            })}
            <button type="button" onClick={addRecipeItem}>+ Add ingredient</button>

            <button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : editingRecipeId ? 'Save changes' : 'Create recipe'}
            </button>
            <button type="button" onClick={cancelRecipeForm} className="stock-delete">Cancel</button>
          </form>
        </div>
      ) : (
        <>
          <div className="stock-stats">
            <div><span>Total recipes</span><strong>{recipes.length}</strong></div>
            <div><span>Active</span><strong>{recipes.filter(r => r.isActive).length}</strong></div>
          </div>

          <div className="stock-table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>Menu item</th>
                  <th>Selling price</th>
                  <th>Recipe cost</th>
                  <th>Food cost %</th>
                  <th>Gross margin %</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recipes.map(recipe => {
                  const latest = recipe.latestVersion;
                  const hasCostingIssues = latest?.costingIssues?.length > 0;
                  const menuItem = menuItemById[recipe.menuItem];
                  return (
                    <tr key={recipe._id}>
                      <td>
                        <strong>{recipe.menuItemName || (menuItem ? menuItem.name : 'Unknown')}</strong>
                      </td>
                      <td>ETB {currency.format(recipe.menuItemSellingPrice || 0)}</td>
                      <td>
                        {hasCostingIssues
                          ? 'Check units'
                          : `ETB ${currency.format(latest ? latest.totalRecipeCost : 0)}`}
                      </td>
                      <td>{hasCostingIssues ? 'ΓÇö' : `${latest ? latest.foodCostPercent : 0}%`}</td>
                      <td>{hasCostingIssues ? 'ΓÇö' : `${latest ? latest.grossProfitMarginPercent : 0}%`}</td>
                      <td>
                        <span className={recipe.isActive ? 'stock-active' : 'stock-archived'}>
                          {recipe.isActive ? 'Active' : 'Archived'}
                        </span>
                      </td>
                      <td>
                        {!readOnly && (
                          <div className="stock-recipe-actions">
                            <button
                              className="stock-edit"
                              type="button"
                              onClick={() => editRecipe(recipe)}
                            >
                              Edit
                            </button>
                            <button
                              className="stock-delete"
                              type="button"
                              onClick={() => toggleArchive(recipe._id, recipe.isActive)}
                            >
                              {recipe.isActive ? 'Archive' : 'Restore'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};

export default RecipeTab;
