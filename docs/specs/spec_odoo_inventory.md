Created At: 2026-12-08T14:31:12-06:00
Completed At: 2026-12-08T14:31:12-06:00
File Path: `file:///home/daniel/Escritorio/dolphin%20saas/.reference/odoo/addons/stock/models/product.py`
Total Lines: 1396
Total Bytes: 71839
Showing lines 1 to 800
The following code has been modified to include a line number before every line, in the format: <line_number>: <original_line>. Please note that any changes targeting the original code should remove the line number, colon, and leading space.
1: # Part of Odoo. See LICENSE file for full copyright and licensing details.
2: 
3: import operator as py_operator
4: from ast import literal_eval
5: from collections import defaultdict
6: from collections.abc import Iterable
7: from dateutil.relativedelta import relativedelta
8: 
9: from odoo import _, api, fields, models
10: from odoo.exceptions import UserError
11: from odoo.fields import Domain
12: from odoo.tools import SQL
13: from odoo.tools.barcode import check_barcode_encoding
14: 
15: PY_OPERATORS = {
16:     '<': py_operator.lt,
17:     '>': py_operator.gt,
18:     '<=': py_operator.le,
19:     '>=': py_operator.ge,
20:     '=': py_operator.eq,
21:     '!=': py_operator.ne,
22:     'in': lambda elem, container: elem in container,
23:     'not in': lambda elem, container: elem not in container,
24: }
25: 
26: SERIAL_PREFIX_FORMAT_HELP_TEXT = """
27:     If multiple products share the same prefix, they will share the same sequence, otherwise the sequence will be dedicated to the product.
28: 
29:     * Legend (for prefix):
30:     - Current Year with Century: %(year)s
31:     - Current Year without Century: %(y)s
32:     - Month: %(month)s
33:     - Day: %(day)s
34:     - Day of the Year: %(doy)s
35:     - Week of the Year: %(woy)s
36:     - Day of the Week (0:Monday): %(weekday)s
37:     - Hour 00->24: %(h24)s
38:     - Hour 00->12: %(h12)s
39:     - Minute: %(min)s
40:     - Second: %(sec)s
41: """
42: 
43: 
44: class ProductProduct(models.Model):
45:     _inherit = "product.product"
46: 
47:     stock_quant_ids = fields.One2many('stock.quant', 'product_id') # used to compute quantities
48:     stock_move_ids = fields.One2many('stock.move', 'product_id') # used to compute quantities
49:     qty_available = fields.Float(
50:         'Quantity On Hand', compute='_compute_quantities', search='_search_qty_available',
51:         inverse='_inverse_qty_available', digits='Product Unit', compute_sudo=False, store=False,
52:         help="Current quantity of products.\n"
53:              "In a context with a single Stock Location, this includes "
54:              "goods stored at this Location, or any of its children.\n"
55:              "In a context with a single Warehouse, this includes "
56:              "goods stored in the Stock Location of this Warehouse, or any "
57:              "of its children.\n"
58:              "stored in the Stock Location of the Warehouse of this Shop, "
59:              "or any of its children.\n"
60:              "Otherwise, this includes goods stored in any Stock Location "
61:              "with 'internal' type.")
62:     virtual_available = fields.Float(
63:         help="Forecast quantity (computed as Quantity On Hand "
64:              "- Outgoing + Incoming)\n"
65:              "In a context with a single Stock Location, this includes "
66:              "goods stored in this location, or any of its children.\n"
67:              "In a context with a single Warehouse, this includes "
68:              "goods stored in the Stock Location of this Warehouse, or any "
69:              "of its children.\n"
70:              "Otherwise, this includes goods stored in any Stock Location "
71:              "with 'internal' type.")
72:     free_qty = fields.Float(
73:         'Free To Use Quantity ', compute='_compute_quantities', search='_search_free_qty',
74:         digits='Product Unit', compute_sudo=False,
75:         help="Available quantity (computed as Quantity On Hand "
76:              "- reserved quantity)\n"
77:              "In a context with a single Stock Location, this includes "
78:              "goods stored in this location, or any of its children.\n"
79:              "In a context with a single Warehouse, this includes "
80:              "goods stored in the Stock Location of this Warehouse, or any "
81:              "of its children.\n"
82:              "Otherwise, this includes goods stored in any Stock Location "
83:              "with 'internal' type.")
84:     incoming_qty = fields.Float(
85:         help="Quantity of planned incoming products.\n"
86:              "In a context with a single Stock Location, this includes "
87:              "goods arriving to this Location, or any of its children.\n"
88:              "In a context with a single Warehouse, this includes "
89:              "goods arriving to the Stock Location of this Warehouse, or "
90:              "any of its children.\n"
91:              "Otherwise, this includes goods arriving to any Stock "
92:              "Location with 'internal' type.")
93:     outgoing_qty = fields.Float(
94:         help="Quantity of planned outgoing products.\n"
95:              "In a context with a single Stock Location, this includes "
96:              "goods leaving this Location, or any of its children.\n"
97:              "In a context with a single Warehouse, this includes "
98:              "goods leaving the Stock Location of this Warehouse, or "
99:              "any of its children.\n"
100:              "Otherwise, this includes goods leaving any Stock "
101:              "Location with 'internal' type.")
102: 
103:     orderpoint_ids = fields.One2many('stock.warehouse.orderpoint', 'product_id', 'Minimum Stock Rules')
104:     nbr_moves_in = fields.Integer(compute='_compute_nbr_moves', compute_sudo=False, help="Number of incoming stock moves in the past 12 months")
105:     nbr_moves_out = fields.Integer(compute='_compute_nbr_moves', compute_sudo=False, help="Number of outgoing stock moves in the past 12 months")
106:     nbr_reordering_rules = fields.Integer('Reordering Rules',
107:         compute='_compute_nbr_reordering_rules', compute_sudo=False)
108:     reordering_min_qty = fields.Float(
109:         compute='_compute_nbr_reordering_rules', compute_sudo=False)
110:     reordering_max_qty = fields.Float(
111:         compute='_compute_nbr_reordering_rules', compute_sudo=False)
112:     putaway_rule_ids = fields.One2many('stock.putaway.rule', 'product_id', 'Putaway Rules')
113:     storage_category_capacity_ids = fields.One2many('stock.storage.category.capacity', 'product_id', 'Storage Category Capacity')
114:     show_on_hand_qty_status_button = fields.Boolean(compute='_compute_show_qty_status_button')
115:     show_forecasted_qty_status_button = fields.Boolean(compute='_compute_show_qty_status_button')
116:     show_qty_update_button = fields.Boolean(compute='_compute_show_qty_update_button')
117:     valid_ean = fields.Boolean('Barcode is valid EAN', compute='_compute_valid_ean')
118:     lot_properties_definition = fields.PropertiesDefinition('Lot Properties')
119: 
120:     @api.depends('product_tmpl_id')
121:     def _compute_show_qty_status_button(self):
122:         for product in self:
123:             product.show_on_hand_qty_status_button = product.product_tmpl_id.show_on_hand_qty_status_button
124:             product.show_forecasted_qty_status_button = product.product_tmpl_id.show_forecasted_qty_status_button
125: 
126:     @api.depends('product_tmpl_id')
127:     def _compute_show_qty_update_button(self):
128:         for product in self:
129:             product.show_qty_update_button = product.product_tmpl_id._should_open_product_quants()
130: 
131:     @api.depends('barcode')
132:     def _compute_valid_ean(self):
133:         self.valid_ean = False
134:         for product in self:
135:             if product.barcode:
136:                 product.valid_ean = check_barcode_encoding(product.barcode.rjust(14, '0'), 'gtin14')
137: 
138:     @api.depends('stock_move_ids.product_qty', 'stock_move_ids.state', 'stock_move_ids.quantity')
139:     @api.depends_context(
140:         'lot_id', 'owner_id', 'package_id', 'from_date', 'to_date',
141:         'location', 'warehouse_id', 'allowed_company_ids', 'is_storable'
142:     )
143:     def _compute_quantities(self):
144:         products = self.with_context(prefetch_fields=False).filtered(lambda p: p.type != 'service').with_context(prefetch_fields=True)
145:         res = products._compute_quantities_dict(self.env.context.get('lot_id'), self.env.context.get('owner_id'), self.env.context.get('package_id'), self.env.context.get('from_date'), self.env.context.get('to_date'))
146:         # Set qty fields to 0 for all products as services have 0 quantities. Also skips calling __setitem__ on products with 0 quantites in res.
147:         self.with_context(skip_qty_available_update=True).qty_available = 0.0
148:         self.incoming_qty = 0.0
149:         self.outgoing_qty = 0.0
150:         self.virtual_available = 0.0
151:         self.free_qty = 0.0
152:         for product in products.with_context(skip_qty_available_update=True):
153:             product.update({key: val for key, val in res[product.id].items() if val})
154: 
155:     def _compute_quantities_dict(self, lot_id, owner_id, package_id, from_date=False, to_date=False):
156:         domain_quant_loc, domain_move_in_loc, domain_move_out_loc, domain_move_in_loc_done, domain_move_out_loc_done = self._get_domain_locations()
157:         domain_quant = [('product_id', 'in', self.ids)] + domain_quant_loc
158:         dates_in_the_past = False
159:         # only to_date as to_date will correspond to qty_available
160:         to_date = self.env.company._to_datetime_upper_bound(to_date)
161: 
162:         if to_date and to_date < fields.Datetime.now():
163:             dates_in_the_past = True
164: 
165:         domain_move_in = [('product_id', 'in', self.ids)] + domain_move_in_loc
166:         domain_move_out = [('product_id', 'in', self.ids)] + domain_move_out_loc
167:         if lot_id is not None:
168:             domain_quant += [('lot_id', '=', lot_id)]
169:             domain_move_in += [('move_line_ids.lot_id', '=', lot_id)]
170:             domain_move_out += [('move_line_ids.lot_id', '=', lot_id)]
171:         if owner_id is not None:
172:             domain_quant += [('owner_id', '=', owner_id)]
173:             domain_move_in += [('restrict_partner_id', '=', owner_id)]
174:             domain_move_out += [('restrict_partner_id', '=', owner_id)]
175:         if 'owners' in self.env.context:
176:             owners = self.env.context['owners']
177:             if owners:
178:                 domain_quant += [('owner_id', 'in', self.env.context['owners'])]
179:                 domain_move_in += [('move_line_ids.owner_id', 'in', owners)]
180:                 domain_move_out += [('move_line_ids.owner_id', 'in', owners)]
181:             else:
182:                 domain_quant += [('owner_id', '=', False)]
183:                 domain_move_in += [('move_line_ids.owner_id', '=', False)]
184:                 domain_move_out += [('move_line_ids.owner_id', '=', False)]
185:         if package_id is not None:
186:             domain_quant += [('package_id', '=', package_id)]
187:         if dates_in_the_past:
188:             # Use the done location domains (simple location_dest_id) for move lines
189:             domain_move_in_done = [('product_id', 'in', self.ids)] + domain_move_in_loc_done
190:             domain_move_out_done = [('product_id', 'in', self.ids)] + domain_move_out_loc_done
191:             if owner_id is not None:
192:                 domain_move_in_done += [('owner_id', '=', owner_id)]
193:                 domain_move_out_done += [('owner_id', '=', owner_id)]
194:             if 'owners' in self.env.context:
195:                 owners = self.env.context['owners']
196:                 if owners:
197:                     domain_move_in_done += [('owner_id', 'in', owners)]
198:                     domain_move_out_done += [('owner_id', 'in', owners)]
199:                 else:
200:                     domain_move_in_done += [('owner_id', '=', False)]
201:                     domain_move_out_done += [('owner_id', '=', False)]
202: 
203:         if from_date:
204:             date_date_expected_domain_from = [('date', '>=', from_date)]
205:             domain_move_in += date_date_expected_domain_from
206:             domain_move_out += date_date_expected_domain_from
207:         if to_date:
208:             date_date_expected_domain_to = [('date', '<=', to_date)]
209:             domain_move_in += date_date_expected_domain_to
210:             domain_move_out += date_date_expected_domain_to
211:         Move = self.env['stock.move'].with_context(active_test=False)
212:         MoveLine = self.env['stock.move.line']
213:         Quant = self.env['stock.quant'].with_context(active_test=False)
214:         domain_move_in_todo = [('state', 'in', ('waiting', 'confirmed', 'assigned', 'partially_available'))] + domain_move_in
215:         domain_move_out_todo = [('state', 'in', ('waiting', 'confirmed', 'assigned', 'partially_available'))] + domain_move_out
216:         moves_in_res = {product.id: product_qty for product, product_qty in Move._read_group(domain_move_in_todo, ['product_id'], ['product_qty:sum'])}
217:         moves_out_res = {product.id: product_qty for product, product_qty in Move._read_group(domain_move_out_todo, ['product_id'], ['product_qty:sum'])}
218:         quants_res = {product.id: (quantity, reserved_quantity) for product, quantity, reserved_quantity in Quant._read_group(domain_quant, ['product_id'], ['quantity:sum', 'reserved_quantity:sum'])}
219:         expired_unreserved_quants_res = {}
220:         if self.env.context.get('with_expiration'):
221:             max_date = self.env.context['to_date'] if self.env.context.get('to_date') and self.env.context.get('fresh_qty_forecast') else self.env.context['with_expiration']
222:             domain_quant += [('removal_date', '<=', max_date)]
223:             expired_unreserved_quants_res = {product.id: quantity - reserved_quantity for product, quantity, reserved_quantity in Quant._read_group(domain_quant, ['product_id'], ['quantity:sum', 'reserved_quantity:sum'])}
224:         moves_in_res_past = defaultdict(float)
225:         moves_out_res_past = defaultdict(float)
226:         if dates_in_the_past:
227:             # Calculate the moves that were done before now to calculate back in time (as most questions will be recent ones)
228:             domain_move_in_done = [('state', '=', 'done'), ('date', '>', to_date)] + domain_move_in_done
229:             domain_move_out_done = [('state', '=', 'done'), ('date', '>', to_date)] + domain_move_out_done
230: 
231:             for product, quantity in MoveLine._read_group(domain_move_in_done, ['product_id'], ['quantity_product_uom:sum']):
232:                 moves_in_res_past[product.id] += quantity
233: 
234:             for product, quantity in MoveLine._read_group(domain_move_out_done, ['product_id'], ['quantity_product_uom:sum']):
235:                 moves_out_res_past[product.id] += quantity
236: 
237:         res = dict()
238:         for product in self.with_context(prefetch_fields=False):
239:             origin_product_id = product._origin.id
240:             product_id = product.id
241:             if not origin_product_id or (
242:                 origin_product_id not in quants_res
243:                 and origin_product_id not in moves_in_res
244:                 and origin_product_id not in moves_out_res
245:                 and origin_product_id not in moves_in_res_past
246:                 and origin_product_id not in moves_out_res_past
247:                 and origin_product_id not in expired_unreserved_quants_res
248:             ):
249:                 res[product_id] = dict.fromkeys(
250:                     ['qty_available', 'free_qty', 'incoming_qty', 'outgoing_qty', 'virtual_available'],
251:                     0.0,
252:                 )
253:                 continue
254:             res[product_id] = {}
255:             if dates_in_the_past:
256:                 qty_available = quants_res.get(origin_product_id, [0.0])[0] - moves_in_res_past.get(origin_product_id, 0.0) + moves_out_res_past.get(origin_product_id, 0.0)
257:             else:
258:                 qty_available = quants_res.get(origin_product_id, [0.0])[0]
259:             reserved_quantity = quants_res.get(origin_product_id, [False, 0.0])[1]
260:             expired_unreserved_qty = expired_unreserved_quants_res.get(origin_product_id, 0.0)
261:             res[product_id]['qty_available'] = product.uom_id.round(qty_available)
262:             res[product_id]['free_qty'] = product.uom_id.round(qty_available - reserved_quantity - expired_unreserved_qty)
263:             res[product_id]['incoming_qty'] = product.uom_id.round(moves_in_res.get(origin_product_id, 0.0))
264:             res[product_id]['outgoing_qty'] = product.uom_id.round(moves_out_res.get(origin_product_id, 0.0))
265:             res[product_id]['virtual_available'] = product.uom_id.round(
266:                 qty_available + res[product_id]['incoming_qty'] - res[product_id]['outgoing_qty'] - expired_unreserved_qty,
267:             )
268: 
269:         return res
270: 
271:     def _inverse_qty_available(self):
272:         """
273:         Inverse method for the 'qty_available' field, enabling manual adjustment of stock on hand quantity
274:         in the product form. To prevent the automatic creation of stock quants when the
275:         'compute_quantities' method is triggered, this method skips quant creation by custom context key.
276:         """
277:         if self.env.context.get('skip_qty_available_update', False):
278:             return
279:         warehouse = None
280:         for product in self:
281:             if (
282:                 product.type == "consu" and product.is_storable and product.uom_id.compare(product.qty_available,
283:                      0.0) >= 0
284:             ):
285:                 if warehouse is None:
286:                     warehouse = self.env['stock.warehouse'].search(
287:                         [('company_id', '=', self.env.company.id)], limit=1
288:                     )
289:                 self.env['stock.quant'].with_context(inventory_mode=True, from_inverse_qty=True).create({
290:                     'product_id': product.id,
291:                     'location_id': warehouse.lot_stock_id.id,
292:                     'inventory_quantity': product.qty_available,
293:                 })._apply_inventory()
294: 
295:     def _compute_nbr_moves(self):
296:         incoming_moves = self.env['stock.move.line']._read_group([
297:                 ('product_id', 'in', self.ids),
298:                 ('state', '=', 'done'),
299:                 ('location_id.warehouse_id', '=', False),
300:                 ('location_dest_id.warehouse_id', '!=', False),
301:                 ('date', '>=', fields.Datetime.now() - relativedelta(years=1))
302:             ], ['product_id'], ['__count'])
303:         outgoing_moves = self.env['stock.move.line']._read_group([
304:                 ('product_id', 'in', self.ids),
305:                 ('state', '=', 'done'),
306:                 ('location_id.warehouse_id', '!=', False),
307:                 ('location_dest_id.warehouse_id', '=', False),
308:                 ('date', '>=', fields.Datetime.now() - relativedelta(years=1))
309:             ], ['product_id'], ['__count'])
310:         res_incoming = {product.id: count for product, count in incoming_moves}
311:         res_outgoing = {product.id: count for product, count in outgoing_moves}
312:         for product in self:
313:             product.nbr_moves_in = res_incoming.get(product.id, 0)
314:             product.nbr_moves_out = res_outgoing.get(product.id, 0)
315: 
316:     def get_components(self):
317:         self.ensure_one()
318:         return self.ids
319: 
320:     def get_routes_actions(self):
321:         """Return the route action types expected for this product.
322: 
323:         Installed modules can extend this list based on the product's relevant
324:         field values, such as vendors or bills of materials.
325:         """
326:         self.ensure_one()
327:         return []
328: 
329:     def _get_description(self, picking_type_id):
330:         """ Hook function meant to be overridden. """
331:         self.ensure_one()
332:         return self.display_name
333: 
334:     def _get_picking_description(self, picking_type_id):
335:         """
336:         Return product receipt/delivery/picking description depending on picking type passed as argument.
337:         """
338:         return {
339:             'incoming': self.description_pickingin,
340:             'outgoing': self.description_pickingout,
341:             'internal': self.description_picking
342:         }.get(picking_type_id.code, '')
343: 
344:     def _get_domain_locations(self):
345:         '''
346:         Parses the context and returns a list of location_ids based on it.
347:         It will return all stock locations when no parameters are given
348:         Possible parameters are shop, warehouse, location, compute_child
349:         '''
350:         Location = self.env['stock.location']
351:         Warehouse = self.env['stock.warehouse']
352: 
353:         def _search_ids(model, values):
354:             ids = set()
355:             domains = []
356:             Model = self.env[model]
357:             rec_names = Model._rec_names_search or [Model._rec_name]
358:             for item in values:
359:                 if isinstance(item, int):
360:                     ids.add(item)
361:                 else:
362:                     domains.append(Domain.OR(Domain(name, 'ilike', item) for name in rec_names))
363:             if domains:
364:                 ids |= set(Model.search(Domain.OR(domains)).ids)
365:             return ids
366: 
367:         # We may receive a location or warehouse from the context, either by explicit
368:         # python code or by the use of dummy fields in the search view.
369:         # Normalize them into a list.
370:         location = self.env.context.get('location') or self.env.context.get('search_location')
371:         if location and not isinstance(location, list):
372:             location = [location]
373:         warehouse = self.env.context.get('warehouse_id') or self.env.context.get('search_warehouse')
374:         if warehouse and not isinstance(warehouse, list):
375:             warehouse = [warehouse]
376:         # filter by location and/or warehouse
377:         if warehouse:
378:             w_ids = set(Warehouse.browse(_search_ids('stock.warehouse', warehouse)).mapped('view_location_id').ids)
379:             if location:
380:                 l_ids = _search_ids('stock.location', location)
381:                 parents = Location.browse(w_ids).mapped("parent_path")
382:                 location_ids = {
383:                     loc.id
384:                     for loc in Location.browse(l_ids)
385:                     if any(loc.parent_path.startswith(parent) for parent in parents)
386:                 }
387:             else:
388:                 location_ids = w_ids
389:         else:
390:             if location:
391:                 location_ids = _search_ids('stock.location', location)
392:             else:
393:                 location_ids = set(Warehouse.search(
394:                     [('company_id', 'in', self.env.companies.ids)]
395:                 ).mapped('view_location_id').ids)
396: 
397:         return self._get_domain_locations_new(location_ids)
398: 
399:     def _get_domain_locations_new(self, location_ids) -> tuple[Domain, Domain, Domain, Domain, Domain]:
400:         if not location_ids:
401:             return (Domain.FALSE,) * 5
402:         locations = self.env['stock.location'].browse(location_ids)
403:         # TDE FIXME: should move the support of child_of + bypass_search_access directly in expression
404:         # this optimizes [('location_id', 'child_of', locations.ids)]
405:         # by avoiding the ORM to search for children locations and injecting a
406:         # lot of location ids into the main query
407:         if self.env.context.get('strict'):
408:             loc_domain = Domain('location_id', 'in', locations.ids)
409:             dest_loc_domain = Domain('location_dest_id', 'in', locations.ids)
410:             dest_loc_domain_out = Domain('location_dest_id', 'not in', locations.ids)
411:             dest_loc_domain_done = dest_loc_domain
412:         elif locations:
413:             descendants_query = SQL(
414:                     """
415:                     (
416:                         WITH RECURSIVE descendants AS (
417:                             SELECT id
418:                             FROM stock_location
419:                             WHERE id IN %s
420: 
421:                             UNION
422: 
423:                             SELECT sl.id
424:                             FROM stock_location sl
425:                             JOIN descendants d
426:                                 ON sl.location_id = d.id
427:                         )
428:                         SELECT id FROM descendants
429:                     )
430:                     """,
431:                     tuple(locations.ids),
432:             )
433:             loc_domain = Domain('location_id', 'in', descendants_query)
434:             # The condition should be split for done and not-done moves as the final_dest_id only make sense
435:             # for the part of the move chain that is not done yet.
436:             dest_loc_domain_done = Domain('location_dest_id', 'in', descendants_query)
437:             dest_loc_domain_in_progress = Domain([
438:                 '|',
439:                     '&', ('forecasted_location_id', '!=', False), ('forecasted_location_id', 'in', descendants_query),
440:                     '&', ('forecasted_location_id', '=', False), ('location_dest_id', 'in', descendants_query),
441:             ])
442:             dest_loc_domain = Domain([
443:                 '|',
444:                     '&', ('state', '=', 'done'), dest_loc_domain_done,
445:                     '&', ('state', '!=', 'done'), dest_loc_domain_in_progress,
446:             ])
447:             dest_loc_domain_out = Domain([
448:                 '|',
449:                     '&', ('state', '=', 'done'), ~dest_loc_domain_done,
450:                     '&', ('state', '!=', 'done'), ~dest_loc_domain_in_progress,
451:             ])
452: 
453:         # returns: (domain_quant_loc, domain_move_in_loc, domain_move_out_loc,
454:         #           domain_move_in_loc_done, domain_move_out_loc_done)
455:         return (
456:             loc_domain,
457:             dest_loc_domain & ~loc_domain,
458:             loc_domain & dest_loc_domain_out,
459:             dest_loc_domain_done & ~loc_domain,
460:             loc_domain & ~dest_loc_domain_done,
461:         )
462: 
463:     def _search_qty_available(self, operator, value):
464:         # In the very specific case we want to retrieve products with stock available, we only need
465:         # to use the quants, not the stock moves. Therefore, we bypass the usual
466:         # '_search_product_quantity' method and call '_search_qty_available_new' instead. This
467:         # allows better performances.
468:         if not ({'from_date', 'to_date'} & set(self.env.context.keys())):
469:             product_ids = self._search_qty_available_new(
470:                 operator, value, self.env.context.get('lot_id'), self.env.context.get('owner_id'),
471:                 self.env.context.get('package_id')
472:             )
473:             return [('id', 'in', product_ids)]
474:         return self._search_product_quantity(operator, value, 'qty_available')
475: 
476:     def _search_free_qty(self, operator, value):
477:         if not ({'from_date', 'to_date'} & set(self.env.context.keys())):
478:             product_ids = self._search_field_by_quants(
479:                 operator, value, self.env.context.get('lot_id'), self.env.context.get('owner_id'),
480:                 self.env.context.get('package_id'), field="free_qty"
481:             )
482:             return [('id', 'in', product_ids)]
483:         return self._search_product_quantity(operator, value, 'free_qty')
484: 
485:     def _search_qty_available_new(self, operator, value, lot_id=False, owner_id=False, package_id=False):
486:         return self._search_field_by_quants(operator, value, lot_id, owner_id, package_id)
487: 
488:     def _search_field_by_quants(self, operator, value, lot_id=False, owner_id=False, package_id=False, field="qty_available"):
489:         ''' Optimized method which doesn't search on stock.moves, only on stock.quants. '''
490:         op = PY_OPERATORS.get(operator)
491:         if not op:
492:             return NotImplemented
493:         if isinstance(value, Iterable) and not isinstance(value, str):
494:             value = {float(v) for v in value}
495:         else:
496:             value = float(value)
497: 
498:         product_ids = set()
499:         domain_quant = self._get_domain_locations()[0]
500:         if lot_id:
501:             domain_quant.append(('lot_id', '=', lot_id))
502:         if owner_id:
503:             domain_quant.append(('owner_id', '=', owner_id))
504:         if package_id:
505:             domain_quant.append(('package_id', '=', package_id))
506:         quants_groupby = self.env['stock.quant']._read_group(domain_quant, ['product_id'], ['quantity:sum', 'reserved_quantity:sum'])
507: 
508:         # check if we need include zero values in result
509:         include_zero = op(0.0, value)
510: 
511:         processed_product_ids = set()
512:         for product, quantity_sum, reserved_sum in quants_groupby:
513:             product_id = product.id
514:             field_sum = quantity_sum - reserved_sum if field == "free_qty" else quantity_sum
515:             if include_zero:
516:                 processed_product_ids.add(product_id)
517:             if op(field_sum, value):
518:                 product_ids.add(product_id)
519: 
520:         if include_zero:
521:             products_without_quants_in_domain = self.env['product.product'].search([
522:                 ('is_storable', '=', True),
523:                 ('id', 'not in', list(processed_product_ids))],
524:                 order='id'
525:             )
526:             product_ids |= set(products_without_quants_in_domain.ids)
527:         return list(product_ids)
528: 
529:     def _compute_nbr_reordering_rules(self):
530:         read_group_res = self.env['stock.warehouse.orderpoint']._read_group(
531:             [('product_id', 'in', self.ids)],
532:             ['product_id'],
533:             ['__count', 'product_min_qty:sum', 'product_max_qty:sum'])
534:         mapped_res = {product: aggregates for product, *aggregates in read_group_res}
535:         for product in self:
536:             count, product_min_qty_sum, product_max_qty_sum = mapped_res.get(product._origin, (0, 0, 0))
537:             product.nbr_reordering_rules = count
538:             product.reordering_min_qty = product_min_qty_sum
539:             product.reordering_max_qty = product_max_qty_sum
540: 
541:     @api.onchange('tracking', 'store_by')
542:     def _onchange_tracking(self):
543:         if any(product.store_by in ('lot', 'serial') and product.qty_available > 0 for product in self):
544:             return {
545:                 'warning': {
546:                     'title': _('Warning!'),
547:                     'message': _("You have product(s) in stock that have no lot/serial number. You can assign lot/serial numbers by doing an inventory adjustment.")}}
548: 
549:     @api.model
550:     def view_header_get(self, view_id, view_type):
551:         res = super().view_header_get(view_id, view_type)
552:         if not res and self.env.context.get('active_id') and self.env.context.get('active_model') == 'stock.location':
553:             return _(
554:                 'Products: %(location)s',
555:                 location=self.env['stock.location'].browse(self.env.context['active_id']).name,
556:             )
557:         return res
558: 
559:     @api.model
560:     def fields_get(self, allfields=None, attributes=None):
561:         res = super().fields_get(allfields, attributes)
562:         context_location = self.env.context.get('location') or self.env.context.get('search_location')
563:         if context_location and isinstance(context_location, int):
564:             location = self.env['stock.location'].browse(context_location)
565:             if location.usage == 'supplier':
566:                 if res.get('virtual_available'):
567:                     res['virtual_available']['string'] = _('Future Receipts')
568:                 if res.get('qty_available'):
569:                     res['qty_available']['string'] = _('Received Qty')
570:             elif location.usage == 'internal':
571:                 if res.get('virtual_available'):
572:                     res['virtual_available']['string'] = _('Forecasted Quantity')
573:             elif location.usage == 'customer':
574:                 if res.get('virtual_available'):
575:                     res['virtual_available']['string'] = _('Future Deliveries')
576:                 if res.get('qty_available'):
577:                     res['qty_available']['string'] = _('Delivered Qty')
578:             elif location.usage == 'inventory':
579:                 if res.get('virtual_available'):
580:                     res['virtual_available']['string'] = _('Future P&L')
581:                 if res.get('qty_available'):
582:                     res['qty_available']['string'] = _('P&L Qty')
583:             elif location.usage == 'production':
584:                 if res.get('virtual_available'):
585:                     res['virtual_available']['string'] = _('Future Productions')
586:                 if res.get('qty_available'):
587:                     res['qty_available']['string'] = _('Produced Qty')
588:         return res
589: 
590:     def action_view_orderpoints(self):
591:         action = self.env["ir.actions.actions"]._for_xml_id("stock.action_orderpoint")
592:         action['context'] = literal_eval(action.get('context'))
593:         action['context'].pop('search_default_trigger', False)
594:         action['context'].update({
595:             'search_default_filter_not_snoozed': True,
596:         })
597:         if self and len(self) == 1:
598:             action['context'].update({
599:                 'default_product_id': self.ids[0],
600:                 'search_default_product_id': self.ids[0]
601:             })
602:         else:
603:             action['domain'] = Domain(action.get('domain') or Domain.TRUE) & Domain('product_id', 'in', self.ids)
604:         return action
605: 
606:     def action_view_routes(self):
607:         return self.mapped('product_tmpl_id').action_view_routes()
608: 
609:     def action_view_stock_move_lines(self):
610:         self.ensure_one()
611:         action = self.env["ir.actions.actions"]._for_xml_id("stock.stock_move_line_action")
612:         action['domain'] = [('product_id', '=', self.id)]
613:         return action
614: 
615:     def action_view_related_putaway_rules(self):
616:         self.ensure_one()
617:         domain = [
618:             '|',
619:                 ('product_id', '=', self.id),
620:                 ('category_id', 'parent_of', self.product_tmpl_id.categ_id.id),
621:         ]
622:         return self.env['product.template']._get_action_view_related_putaway_rules(domain)
623: 
624:     def action_view_storage_category_capacity(self):
625:         action = self.env["ir.actions.actions"]._for_xml_id("stock.action_storage_category_capacity")
626:         action['context'] = {
627:             'hide_package_type': True,
628:         }
629:         if len(self) == 1:
630:             action['context'].update({
631:                 'default_product_id': self.id,
632:             })
633:         action['domain'] = [('product_id', 'in', self.ids)]
634:         return action
635: 
636:     def action_open_product_lot(self):
637:         self.ensure_one()
638:         action = self.env["ir.actions.actions"]._for_xml_id("stock.action_product_production_lot_form")
639:         action['domain'] = [
640:             ('product_id', '=', self.id),
641:             '|', ('location_id', '=', False),
642:                  ('location_id', 'any', self.env['stock.location']._check_company_domain(self.env.context['allowed_company_ids']))
643:         ]
644:         action['context'] = {
645:             'default_product_id': self.id,
646:             'set_product_readonly': True,
647:             'search_default_group_by_location': True,
648:         }
649:         return action
650: 
651:     # Be aware that the exact same function exists in product.template
652:     def action_open_quants(self):
653:         hide_location = not self.env.user.has_group('stock.group_stock_multi_locations')
654:         hide_lot = not any(product.tracking in ['lot', 'serial'] for product in self)
655:         self = self.with_context(
656:             hide_location=hide_location, hide_lot=hide_lot,
657:         )
658: 
659:         # If user have rights to write on quant, we define the view as editable.
660:         if self.env.user.has_group('stock.group_stock_user'):
661:             self = self.with_context(inventory_mode=True)
662:             # Set default location id if multilocations is inactive
663:             if not self.env.user.has_group('stock.group_stock_multi_locations'):
664:                 user_company = self.env.company
665:                 warehouse = self.env['stock.warehouse'].search(
666:                     [('company_id', '=', user_company.id)], limit=1
667:                 )
668:                 if warehouse:
669:                     self = self.with_context(default_location_id=warehouse.lot_stock_id.id)
670:         # Set default product id if quants concern only one product
671:         if len(self) == 1:
672:             self = self.with_context(
673:                 default_product_id=self.id,
674:                 single_product=True
675:             )
676:         else:
677:             self = self.with_context(product_tmpl_ids=self.product_tmpl_id.ids)
678:         action = self.env['stock.quant'].action_view_quants()
679:         # note that this action is used by different views w/varying customizations
680:         if not self.env.context.get('is_stock_report'):
681:             action['domain'] = [('product_id', 'in', self.ids)]
682:             action["name"] = _('Update Quantity')
683:         return action
684: 
685:     def action_product_forecast_report(self):
686:         self.ensure_one()
687:         if not self.env.user._get_default_warehouse_id():
688:             self.env['stock.warehouse']._warehouse_redirect_warning()
689:         action = self.env["ir.actions.actions"]._for_xml_id("stock.stock_forecasted_product_product_action")
690:         return action
691: 
692:     def write(self, vals):
693:         if 'active' in vals:
694:             self.filtered(lambda p: p.active != vals['active']).with_context(active_test=False).orderpoint_ids.write({
695:                 'active': vals['active']
696:             })
697:         return super().write(vals)
698: 
699:     def _get_quantity_in_progress(self, location_ids=False, warehouse_ids=False):
700:         return defaultdict(float), defaultdict(float)
701: 
702:     def _get_rules_from_location(self, location, route_ids=False, seen_rules=False):
703:         if not seen_rules:
704:             seen_rules = self.env['stock.rule']
705:         warehouse = location.warehouse_id
706:         rule = self.env['stock.rule'].with_context(active_test=True)._get_rule(self, location, {
707:             'route_ids': route_ids,
708:             'warehouse_id': warehouse,
709:         })
710:         if rule in seen_rules:
711:             raise UserError(_("Invalid rule's configuration, the following rule causes an endless loop: %s", rule.display_name))
712:         if not rule:
713:             return seen_rules
714:         if rule.procure_method == 'make_to_stock' or rule.action not in ('pull_push', 'pull'):
715:             return seen_rules | rule
716:         else:
717:             return self._get_rules_from_location(
718:                 rule.location_src_id, route_ids=route_ids, seen_rules=seen_rules | rule
719:             )
720: 
721:     def _get_dates_info(self, date, location, route_ids=False):
722:         rules = self._get_rules_from_location(location, route_ids=route_ids)
723:         delays, _ = rules._get_lead_days(self, bypass_delay_description=True)
724:         return {
725:             'date_planned': date,
726:             'date_order': date - relativedelta(days=delays['purchase_delay']),
727:         }
728: 
729:     def _get_only_qty_available(self):
730:         """ Get only quantities available, it is equivalent to read qty_available
731:         but avoid fetching other qty fields (avoid costly read group on moves)
732: 
733:         :rtype: defaultdict(float)
734:         """
735:         domain_quant = Domain.AND([self._get_domain_locations()[0], [('product_id', 'in', self.ids)]])
736:         quants_groupby = self.env['stock.quant']._read_group(domain_quant, ['product_id'], ['quantity:sum'])
737:         currents = defaultdict(float)
738:         currents.update({product.id: quantity for product, quantity in quants_groupby})
739:         return currents
740: 
741:     def _filter_to_unlink(self):
742:         domain = [('product_id', 'in', self.ids)]
743:         lines = self.env['stock.lot']._read_group(domain, ['product_id'])
744:         linked_product_ids = [product.id for [product] in lines]
745:         return super(ProductProduct, self - self.browse(linked_product_ids))._filter_to_unlink()
746: 
747:     @api.model
748:     def _count_returned_sn_products(self, sn_lot):
749:         domain = self._count_returned_sn_products_domain(sn_lot, or_domains=[])
750:         if not domain:
751:             return 0
752:         return self.env['stock.move.line'].search_count(domain)
753: 
754:     @api.model
755:     def _count_returned_sn_products_domain(self, sn_lot, or_domains):
756:         if not or_domains:
757:             return None
758:         return Domain([
759:             ('lot_id', '=', sn_lot.id),
760:             ('quantity', '=', 1),
761:             ('state', '=', 'done'),
762:         ]) & Domain.OR(or_domains)
763: 
764:     def _update_uom(self, to_uom_id):
765:         for uom, product, moves in self.env['stock.move']._read_group(
766:             [('product_id', 'in', self.ids)],
767:             ['uom_id', 'product_id'],
768:             ['id:recordset'],
769:         ):
770:             if uom != product.product_tmpl_id.uom_id:
771:                 raise UserError(_('As other units of measure (ex : %(problem_uom)s) '
772:                 'than %(uom)s have already been used for this product, the change of unit of measure can not be done.'
773:                 'If you want to change it, please archive the product and create a new one.',
774:                 problem_uom=uom.name, uom=product.product_tmpl_id.uom_id.name))
775:             moves.uom_id = to_uom_id
776: 
777:         for uom, product, move_lines in self.env['stock.move.line']._read_group(
778:             [('product_id', 'in', self.ids)],
779:             ['uom_id', 'product_id'],
780:             ['id:recordset'],
781:         ):
782:             if uom != product.product_tmpl_id.uom_id:
783:                 raise UserError(_('As other units of measure (ex : %(problem_uom)s) '
784:                 'than %(uom)s have already been used for this product, the change of unit of measure can not be done.'
785:                 'If you want to change it, please archive the product and create a new one.',
786:                 problem_uom=uom.name, uom=product.product_tmpl_id.uom_id.name))
787:             move_lines.uom_id = to_uom_id
788:         return super()._update_uom(to_uom_id)
789: 
790:     def filter_has_routes(self):
791:         """ Return products with route_ids
792:             or whose categ_id has total_route_ids.
793:         """
794:         products_with_routes = self.env['product.product']
795:         # retrieve products with route_ids
796:         products_with_routes += self.search([('id', 'in', self.ids), ('route_ids', '!=', False)])
797:         # retrive products with categ_ids having routes
798:         products_with_routes += self.search([('id', 'in', (self - products_with_routes).ids), ('categ_id.total_route_ids', '!=', False)])
799:         return products_with_routes
800: 
The above content does NOT show the entire file contents. If you need to view any lines of the file which were not shown to complete your task, call this tool again to view those lines.
