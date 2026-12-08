Created At: 2026-12-08T14:30:50-06:00
Completed At: 2026-12-08T14:30:50-06:00
File Path: `file:///home/daniel/Documentos/nav/src/app/panel/pedidos/page.tsx`
Total Lines: 1742
Total Bytes: 74719
Showing lines 800 to 1599
The following code has been modified to include a line number before every line, in the format: <line_number>: <original_line>. Please note that any changes targeting the original code should remove the line number, colon, and leading space.
800:           {actionNotice && (
801:             <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium text-xs">
802:               <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
803:               <span>{actionNotice}</span>
804:             </div>
805:           )}
806:         </div>
807: 
808:         <div className="flex items-center gap-2 relative">
809:           {/* Única acción directa */}
810:           <SendKitchenMessageButton
811:             variant="compact"
812:             label="Mensaje a cocina"
813:             className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 text-xs font-medium transition-colors cursor-pointer"
814:           />
815: 
816:           {/* Botón de menú secundario */}
817:           <div className="relative" ref={topMenuRef}>
818:             <button
819:               type="button"
820:               onClick={() => setShowTopMenu(!showTopMenu)}
821:               className="p-2 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 transition-colors cursor-pointer"
822:               title="Más opciones"
823:             >
824:               <MoreHorizontal className="w-5 h-5" />
825:             </button>
826: 
827:             {showTopMenu && (
828:               <div className="absolute right-0 mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-lg p-3 space-y-3 z-30">
829:                 {/* Estado de conexión */}
830:                 <div className="flex items-center justify-between text-xs text-neutral-600 pb-2 border-b border-neutral-100">
831:                   <span>Conexión:</span>
832:                   <div className="flex items-center gap-1.5">
833:                     <span
834:                       className={`w-2 h-2 rounded-full ${
835:                         isConnected ? "bg-emerald-500" : "bg-amber-500"
836:                       }`}
837:                     />
838:                     <span className="font-medium text-neutral-700">
839:                       {isConnected ? "En vivo (SSE)" : "Sincronizando"}
840:                     </span>
841:                   </div>
842:                 </div>
843: 
844:                 {/* Filtro por tipo */}
845:                 <div className="space-y-1">
846:                   <label className="text-[11px] font-medium text-neutral-500">Filtrar por modalidad</label>
847:                   <select
848:                     value={typeFilter}
849:                     onChange={(e) => setTypeFilter(e.target.value)}
850:                     className="w-full bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-none cursor-pointer"
851:                   >
852:                     <option value="ALL">Todos los tipos</option>
853:                     <option value="DINE_IN">En el local</option>
854:                     <option value="PICKUP">Para llevar</option>
855:                     <option value="DELIVERY">A domicilio</option>
856:                   </select>
857:                 </div>
858: 
859:                 {/* Toggle de sonido */}
860:                 <div className="flex items-center justify-between text-xs text-neutral-700 pt-1">
861:                   <span>Sonido de alertas</span>
862:                   <button
863:                     type="button"
864:                     onClick={() => setSoundEnabled(!soundEnabled)}
865:                     className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
866:                       soundEnabled
867:                         ? "bg-amber-50 text-amber-800 border-amber-200"
868:                         : "bg-neutral-100 text-neutral-500 border-neutral-200"
869:                     }`}
870:                   >
871:                     {soundEnabled ? "Activado" : "Silenciado"}
872:                   </button>
873:                 </div>
874: 
875:                 <div className="pt-2 border-t border-neutral-100 space-y-1">
876:                   {/* Enlace directo a Terminal LAN */}
877:                   <Link
878:                     href="/panel/impresoras"
879:                     onClick={() => setShowTopMenu(false)}
880:                     className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-neutral-50 text-neutral-700 text-xs font-medium transition-colors"
881:                   >
882:                     <div className="flex items-center gap-2">
883:                       <Printer className="w-3.5 h-3.5 text-neutral-500" />
884:                       <span>Terminal LAN</span>
885:                     </div>
886:                     <span className="text-[10px] text-neutral-400 font-mono">58mm</span>
887:                   </Link>
888: 
889:                   {/* Enlace al Historial de Pedidos */}
890:                   <Link
891:                     href="/panel/historial"
892:                     onClick={() => setShowTopMenu(false)}
893:                     className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-neutral-50 text-neutral-700 text-xs font-medium transition-colors"
894:                   >
895:                     <div className="flex items-center gap-2">
896:                       <History className="w-3.5 h-3.5 text-neutral-500" />
897:                       <span>Historial de pedidos</span>
898:                     </div>
899:                     {historyCount > 0 && (
900:                       <span className="px-1.5 py-0.2 rounded-full bg-neutral-100 text-neutral-600 font-mono text-[10px] border border-neutral-200">
901:                         {historyCount}
902:                       </span>
903:                     )}
904:                   </Link>
905:                 </div>
906:               </div>
907:             )}
908:           </div>
909:         </div>
910:       </div>
911: 
912:       {/* Tablero Kanban de 3 columnas activas (Aceptados, En Cocina, Listos) */}
913:       <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
914:         {loading ? (
915:           <div className="col-span-full h-64 flex items-center justify-center text-neutral-400 text-sm">
916:             Cargando tablero...
917:           </div>
918:         ) : (
919:           KANBAN_COLUMNS.map((col) => {
920:             const columnOrders = ordersByStatus[col.status] || [];
921:             return (
922:               <div key={col.status} className="flex flex-col min-h-[300px]">
923:                 {/* Cabecera de columna */}
924:                 <div className="pb-3 mb-4 border-b border-neutral-200 flex items-center justify-between">
925:                   <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
926:                     {col.title}
927:                   </span>
928:                   <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
929:                     {columnOrders.length}
930:                   </span>
931:                 </div>
932: 
933:                 {/* Lista de tarjetas */}
934:                 <div className="space-y-4">
935:                   {columnOrders.length === 0 ? (
936:                     <div className="h-32 flex items-center justify-center text-neutral-400 text-xs italic">
937:                       Sin pedidos
938:                     </div>
939:                   ) : (
940:                     columnOrders.map((order) => {
941:                       const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
942:                       const paid = isOrderPaid(order);
943: 
944:                       return (
945:                         <div
946:                           key={order.id}
947:                           onClick={() => setSelectedOrder(order)}
948:                           className="p-5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-400 transition-colors flex flex-col gap-4 cursor-pointer select-none"
949:                         >
950:                           {/* Cabecera de tarjeta: Número, Tipo y Estado de Pago */}
951:                           <div className="flex items-start justify-between gap-2">
952:                             <div className="space-y-1 min-w-0">
953:                               <div className="flex items-center gap-2 flex-wrap">
954:                                 <span className="text-sm font-bold text-neutral-900 font-mono">
955:                                   #{order.orderNumber}
956:                                 </span>
957:                                 <span className="text-[11px] font-medium text-neutral-500">
958:                                   {order.type === "DINE_IN"
959:                                     ? (order.tableNumber || "Mesa")
960:                                     : order.type === "PICKUP"
961:                                     ? "Para llevar"
962:                                     : "A domicilio"}
963:                                 </span>
964:                               </div>
965:                               {order.customerName && (
966:                                 <div className="text-xs text-neutral-700 font-medium truncate">
967:                                   {order.customerName}
968:                                 </div>
969:                               )}
970:                             </div>
971: 
972:                             {/* ÚNICA SEÑAL DE ESTADO DE PAGO */}
973:                             <div className="shrink-0">
974:                               {paid ? (
975:                                 <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-50 text-neutral-600 border border-neutral-200">
976:                                   Pagado
977:                                 </span>
978:                               ) : (
979:                                 <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50/70 text-amber-800 border border-amber-200">
980:                                   Por cobrar
981:                                 </span>
982:                               )}
983:                             </div>
984:                           </div>
985: 
986:                           {/* Lista de platillos directa (sin cajas anidadas) */}
987:                           <div className="text-xs text-neutral-600 space-y-1">
988:                             {order.items.slice(0, 4).map((item) => (
989:                               <div key={item.id} className="truncate">
990:                                 <span className="font-semibold text-neutral-800">{item.quantity}x</span>{" "}
991:                                 {item.name}
992:                               </div>
993:                             ))}
994:                             {order.items.length > 4 && (
995:                               <div className="text-[11px] text-neutral-400 font-medium">
996:                                 + {order.items.length - 4} platillos más
997:                               </div>
998:                             )}
999:                           </div>
1000: 
1001:                           {order.notes && (
1002:                             <div className="text-[11px] text-neutral-500 italic line-clamp-1">
1003:                               Nota: {order.notes}
1004:                             </div>
1005:                           )}
1006: 
1007:                           {/* Pie con total y ÚNICA ACCIÓN PRINCIPAL */}
1008:                           <div className="pt-3 border-t border-neutral-100 flex items-center justify-between">
1009:                             <div>
1010:                               <div className="text-[10px] text-neutral-400 font-medium">
1011:                                 {itemCount} {itemCount === 1 ? "ítem" : "ítems"}
1012:                               </div>
1013:                               <div className="text-sm font-bold text-neutral-900 font-mono">
1014:                                 {formatCentsToMxn(order.total)}
1015:                               </div>
1016:                             </div>
1017: 
1018:                             <div>
1019:                               {/* Única acción principal */}
1020:                               {order.status === "NEW" && (
1021:                                 <button
1022:                                   type="button"
1023:                                   disabled={updatingOrderId === order.id}
1024:                                   onClick={(e) => {
1025:                                     e.stopPropagation();
1026:                                     handleUpdateStatus(order.id, "ACCEPTED");
1027:                                   }}
1028:                                   className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
1029:                                 >
1030:                                   Aceptar
1031:                                 </button>
1032:                               )}
1033: 
1034:                               {order.status === "ACCEPTED" && (
1035:                                 <button
1036:                                   type="button"
1037:                                   disabled={updatingOrderId === order.id}
1038:                                   onClick={(e) => {
1039:                                     e.stopPropagation();
1040:                                     handleUpdateStatus(order.id, "PREPARING");
1041:                                   }}
1042:                                   className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
1043:                                 >
1044:                                   A Cocina
1045:                                 </button>
1046:                               )}
1047: 
1048:                               {order.status === "PREPARING" && (
1049:                                 <button
1050:                                   type="button"
1051:                                   disabled={updatingOrderId === order.id}
1052:                                   onClick={(e) => {
1053:                                     e.stopPropagation();
1054:                                     handleUpdateStatus(order.id, "READY");
1055:                                   }}
1056:                                   className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
1057:                                 >
1058:                                   Marcar Listo
1059:                                 </button>
1060:                               )}
1061: 
1062:                               {order.status === "READY" && (
1063:                                 paid ? (
1064:                                   <button
1065:                                     type="button"
1066:                                     disabled={updatingOrderId === order.id}
1067:                                     onClick={(e) => {
1068:                                       e.stopPropagation();
1069:                                       handleUpdateStatus(order.id, "DELIVERED");
1070:                                     }}
1071:                                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
1072:                                   >
1073:                                     Entregar
1074:                                   </button>
1075:                                 ) : (
1076:                                   <button
1077:                                     type="button"
1078:                                     disabled={updatingOrderId === order.id}
1079:                                     onClick={(e) => {
1080:                                       e.stopPropagation();
1081:                                       setPendingPayOrder(order);
1082:                                       setDeliverOnPay(true);
1083:                                       setPayMethod(order.paymentMethod || "EFECTIVO");
1084:                                       setCashReceivedInput("");
1085:                                       setPayError(null);
1086:                                     }}
1087:                                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
1088:                                   >
1089:                                     Cobrar
1090:                                   </button>
1091:                                 )
1092:                               )}
1093:                             </div>
1094:                           </div>
1095:                         </div>
1096:                       );
1097:                     })
1098:                   )}
1099:                 </div>
1100:               </div>
1101:             );
1102:           })
1103:         )}
1104:       </div>
1105: 
1106:       {/* ========================================================================= */}
1107:       {/* MODAL PRINCIPAL DE PEDIDO: AGREGAR, CANCELAR COSAS, PAGAR, ETC */}
1108:       {/* ========================================================================= */}
1109:       {selectedOrder && (
1110:         <div className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center p-4">
1111:           <div className="bg-white border border-neutral-200 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden text-neutral-900 animate-in fade-in zoom-in-95 duration-150">
1112:             {/* Cabecera del Popup */}
1113:             <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/50">
1114:               <div>
1115:                 <div className="flex items-center gap-2">
1116:                   <h3 className="text-lg font-bold text-neutral-900 font-mono">
1117:                     Pedido #{selectedOrder.orderNumber}
1118:                   </h3>
1119:                   <span className="text-xs px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-medium border border-neutral-200">
1120:                     {selectedOrder.status}
1121:                   </span>
1122:                   {/* Badge de Pago en el Popup */}
1123:                   {isOrderPaid(selectedOrder) ? (
1124:                     <span className="text-xs px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold border border-neutral-200 flex items-center gap-1">
1125:                       <CheckCircle2 className="w-3.5 h-3.5 text-neutral-600" />
1126:                       Pagado
1127:                     </span>
1128:                   ) : (
1129:                     <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200 flex items-center gap-1">
1130:                       <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
1131:                       Por cobrar
1132:                     </span>
1133:                   )}
1134:                 </div>
1135:                 <p className="text-[11px] text-neutral-400 mt-0.5">
1136:                   Registrado a las {new Date(selectedOrder.createdAt).toLocaleTimeString("es-MX")}
1137:                   {selectedOrder.createdBy && ` por ${selectedOrder.createdBy.name}`}
1138:                 </p>
1139:               </div>
1140:               <button
1141:                 type="button"
1142:                 onClick={() => setSelectedOrder(null)}
1143:                 className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
1144:               >
1145:                 <X className="w-5 h-5" />
1146:               </button>
1147:             </div>
1148: 
1149:             <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
1150:               {/* Información del cliente y servicio */}
1151:               <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
1152:                 <div className="flex justify-between">
1153:                   <span className="text-neutral-500">Modalidad:</span>
1154:                   <span className="text-neutral-900 font-medium">
1155:                     {selectedOrder.type === "DINE_IN"
1156:                       ? `Consumo en Salón (${selectedOrder.tableNumber || "Mesa"})`
1157:                       : selectedOrder.type === "PICKUP"
1158:                       ? "Para Llevar"
1159:                       : "A Domicilio"}
1160:                   </span>
1161:                 </div>
1162:                 {selectedOrder.customerName && (
1163:                   <div className="flex justify-between">
1164:                     <span className="text-neutral-500">Cliente:</span>
1165:                     <span className="text-neutral-900 font-medium">{selectedOrder.customerName}</span>
1166:                   </div>
1167:                 )}
1168:                 {selectedOrder.customerPhone && (
1169:                   <div className="flex justify-between">
1170:                     <span className="text-neutral-500">Teléfono:</span>
1171:                     <span className="text-neutral-900 font-mono">{selectedOrder.customerPhone}</span>
1172:                   </div>
1173:                 )}
1174:                 {selectedOrder.address && (
1175:                   <div className="flex justify-between">
1176:                     <span className="text-neutral-500">Dirección:</span>
1177:                     <span className="text-neutral-900 text-right">{selectedOrder.address}</span>
1178:                   </div>
1179:                 )}
1180:                 {selectedOrder.notes && (
1181:                   <div className="pt-2 border-t border-neutral-200 text-neutral-600 italic">
1182:                     Instrucción: {selectedOrder.notes}
1183:                   </div>
1184:                 )}
1185:               </div>
1186: 
1187:               {/* SECCIÓN DE ESTADO DE PAGO / BOTÓN COBRAR */}
1188:               <div
1189:                 className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
1190:                   isOrderPaid(selectedOrder)
1191:                     ? "bg-neutral-50 border-neutral-200"
1192:                     : "bg-amber-50/50 border-amber-200"
1193:                 }`}
1194:               >
1195:                 <div>
1196:                   <div className="flex items-center gap-2">
1197:                     <span
1198:                       className={`text-xs font-bold uppercase tracking-wider ${
1199:                         isOrderPaid(selectedOrder) ? "text-neutral-700" : "text-amber-800"
1200:                       }`}
1201:                     >
1202:                       {isOrderPaid(selectedOrder) ? "Cobro Completado" : "Pendiente de Cobro"}
1203:                     </span>
1204:                     <span className="text-neutral-500 font-mono">
1205:                       {formatPaymentMethod(selectedOrder.paymentMethod)}
1206:                     </span>
1207:                   </div>
1208:                   <div className="text-[11px] text-neutral-600 mt-0.5">
1209:                     Total a pagar:{" "}
1210:                     <span className="font-bold font-mono text-neutral-900 text-xs">
1211:                       {formatCentsToMxn(selectedOrder.total)}
1212:                     </span>
1213:                     {selectedOrder.changeGiven !== null && (
1214:                       <span className="text-neutral-700 ml-2">
1215:                         (Cambio: {formatCentsToMxn(selectedOrder.changeGiven)})
1216:                       </span>
1217:                     )}
1218:                   </div>
1219:                 </div>
1220: 
1221:                 {!isOrderPaid(selectedOrder) && (
1222:                   <button
1223:                     type="button"
1224:                     onClick={() => {
1225:                       setPendingPayOrder(selectedOrder);
1226:                       setDeliverOnPay(false);
1227:                       setPayMethod(selectedOrder.paymentMethod || "EFECTIVO");
1228:                       setCashReceivedInput("");
1229:                       setPayError(null);
1230:                     }}
1231:                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
1232:                   >
1233:                     <DollarSign className="w-4 h-4" />
1234:                     <span>Cobrar Pedido</span>
1235:                   </button>
1236:                 )}
1237:               </div>
1238: 
1239:               {/* SECCIÓN DE PLATILLOS */}
1240:               <div>
1241:                 <div className="flex items-center justify-between mb-2">
1242:                   <div className="font-semibold text-neutral-800 flex items-center gap-2">
1243:                     <UtensilsCrossed className="w-3.5 h-3.5 text-neutral-500" />
1244:                     <span>Platillos de la Orden ({selectedOrder.items.length})</span>
1245:                   </div>
1246:                   {/* Botón "+ Agregar Platillo" */}
1247:                   <button
1248:                     type="button"
1249:                     onClick={() => {
1250:                       loadMenuCatalog();
1251:                       setIsAddProductModalOpen(true);
1252:                     }}
1253:                     className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
1254:                   >
1255:                     <Plus className="w-3.5 h-3.5" />
1256:                     <span>Agregar Platillo</span>
1257:                   </button>
1258:                 </div>
1259: 
1260:                 {/* Lista interactiva de ítems de la orden */}
1261:                 <div className="space-y-2">
1262:                   {selectedOrder.items.length === 0 ? (
1263:                     <div className="p-4 rounded-xl bg-neutral-50 border border-dashed border-neutral-200 text-center text-neutral-400">
1264:                       No hay platillos en esta comanda.
1265:                     </div>
1266:                   ) : (
1267:                     selectedOrder.items.map((item) => {
1268:                       let modifiers: Array<{ name: string; priceDelta: number }> = [];
1269:                       try {
1270:                         modifiers = JSON.parse(item.selectedModifiers);
1271:                       } catch {
1272:                         modifiers = [];
1273:                       }
1274: 
1275:                       return (
1276:                         <div
1277:                           key={item.id}
1278:                           className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 transition-colors space-y-2"
1279:                         >
1280:                           <div className="flex items-start justify-between gap-2">
1281:                             {/* Control de cantidad (+ y -) */}
1282:                             <div className="flex items-center gap-1.5 bg-white border border-neutral-200 rounded-lg p-0.5">
1283:                               <button
1284:                                 type="button"
1285:                                 disabled={itemActionLoading}
1286:                                 onClick={() => {
1287:                                   if (item.quantity > 1) {
1288:                                     handleUpdateQuantity(item.id, item.quantity - 1);
1289:                                   } else {
1290:                                     handleRemoveItem(item.id, item.name);
1291:                                   }
1292:                                 }}
1293:                                 className="w-6 h-6 rounded flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors disabled:opacity-40 cursor-pointer"
1294:                                 title={item.quantity > 1 ? "Reducir cantidad" : "Eliminar de la orden"}
1295:                               >
1296:                                 {item.quantity > 1 ? <Minus className="w-3 h-3" /> : <Trash2 className="w-3 h-3 text-rose-500" />}
1297:                               </button>
1298:                               <span className="font-mono font-bold text-neutral-900 px-1 text-xs">
1299:                                 {item.quantity}
1300:                               </span>
1301:                               <button
1302:                                 type="button"
1303:                                 disabled={itemActionLoading}
1304:                                 onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
1305:                                 className="w-6 h-6 rounded flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors disabled:opacity-40 cursor-pointer"
1306:                                 title="Aumentar cantidad"
1307:                               >
1308:                                 <Plus className="w-3 h-3" />
1309:                               </button>
1310:                             </div>
1311: 
1312:                             {/* Nombre y detalles */}
1313:                             <div className="flex-1 min-w-0">
1314:                               <div className="font-medium text-neutral-900 truncate">{item.name}</div>
1315:                               <div className="text-[11px] text-neutral-500 font-mono">
1316:                                 Unitario: {formatCentsToMxn(item.price)}
1317:                               </div>
1318:                             </div>
1319: 
1320:                             {/* Total de este platillo y botón de cancelar/eliminar */}
1321:                             <div className="flex items-center gap-2">
1322:                               <span className="font-mono font-bold text-neutral-900 text-sm">
1323:                                 {formatCentsToMxn(item.totalPrice)}
1324:                               </span>
1325:                               <button
1326:                                 type="button"
1327:                                 disabled={itemActionLoading}
1328:                                 onClick={() => handleRemoveItem(item.id, item.name)}
1329:                                 className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
1330:                                 title="Cancelar / Eliminar este platillo de la orden"
1331:                               >
1332:                                 <Trash2 className="w-3.5 h-3.5" />
1333:                               </button>
1334:                             </div>
1335:                           </div>
1336: 
1337:                           {/* Modificadores */}
1338:                           {modifiers.length > 0 && (
1339:                             <div className="text-[11px] text-neutral-500 pl-3 space-y-0.5 border-l border-neutral-200">
1340:                               {modifiers.map((m, idx) => (
1341:                                 <div key={idx} className="flex justify-between">
1342:                                   <span>• {m.name}</span>
1343:                                   {m.priceDelta > 0 && (
1344:                                     <span className="font-mono text-neutral-500">
1345:                                       +{formatCentsToMxn(m.priceDelta)}
1346:                                     </span>
1347:                                   )}
1348:                                 </div>
1349:                               ))}
1350:                             </div>
1351:                           )}
1352: 
1353:                           {item.notes && (
1354:                             <div className="text-[10px] text-neutral-500 italic">
1355:                               Nota: {item.notes}
1356:                             </div>
1357:                           )}
1358:                         </div>
1359:                       );
1360:                     })
1361:                   )}
1362:                 </div>
1363:               </div>
1364: 
1365:               {/* Totales */}
1366:               <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
1367:                 <div className="flex justify-between text-neutral-500">
1368:                   <span>Subtotal:</span>
1369:                   <span className="font-mono text-neutral-900">{formatCentsToMxn(selectedOrder.subtotal)}</span>
1370:                 </div>
1371:                 {selectedOrder.deliveryFee > 0 && (
1372:                   <div className="flex justify-between text-neutral-500">
1373:                     <span>Envío:</span>
1374:                     <span className="font-mono text-neutral-900">
1375:                       {formatCentsToMxn(selectedOrder.deliveryFee)}
1376:                     </span>
1377:                   </div>
1378:                 )}
1379:                 <div className="flex justify-between font-bold text-neutral-900 text-sm pt-2 border-t border-neutral-200">
1380:                   <span>Total:</span>
1381:                   <span className="font-mono text-neutral-900 text-base">
1382:                     {formatCentsToMxn(selectedOrder.total)}
1383:                   </span>
1384:                 </div>
1385:               </div>
1386:             </div>
1387: 
1388:             {/* Acciones de estado y comandos dentro del modal */}
1389:             <div className="p-4 border-t border-neutral-200 bg-neutral-50/50 flex flex-wrap items-center justify-between gap-2">
1390:               <div className="flex items-center gap-2">
1391:                 <button
1392:                   type="button"
1393:                   onClick={() => handlePrintComanda(selectedOrder)}
1394:                   className="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium transition-colors flex items-center gap-1.5 border border-neutral-200 cursor-pointer"
1395:                   title="Imprimir comanda para cocina"
1396:                 >
1397:                   <Printer className="w-3.5 h-3.5 text-neutral-500" />
1398:                   Comanda
1399:                 </button>
1400:                 <button
1401:                   type="button"
1402:                   onClick={() => handlePrintCustomerReceipt(selectedOrder)}
1403:                   className="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium transition-colors flex items-center gap-1.5 border border-neutral-200 cursor-pointer"
1404:                   title="Imprimir ticket para cliente"
1405:                 >
1406:                   <Printer className="w-3.5 h-3.5 text-neutral-500" />
1407:                   Ticket
1408:                 </button>
1409:                 {selectedOrder.status !== "CANCELLED" && selectedOrder.status !== "DELIVERED" && (
1410:                   <button
1411:                     type="button"
1412:                     disabled={updatingOrderId === selectedOrder.id}
1413:                     onClick={() => {
1414:                       if (window.confirm("¿Seguro que deseas cancelar toda la orden?")) {
1415:                         handleUpdateStatus(selectedOrder.id, "CANCELLED");
1416:                       }
1417:                     }}
1418:                     className="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 text-xs font-medium transition-colors cursor-pointer"
1419:                   >
1420:                     Cancelar Orden
1421:                   </button>
1422:                 )}
1423:               </div>
1424: 
1425:               {/* Botones de progresión de estado */}
1426:               <div className="flex gap-2 ml-auto">
1427:                 {selectedOrder.status === "NEW" && (
1428:                   <button
1429:                     type="button"
1430:                     disabled={updatingOrderId === selectedOrder.id}
1431:                     onClick={() => handleUpdateStatus(selectedOrder.id, "ACCEPTED")}
1432:                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
1433:                   >
1434:                     Aceptar Pedido
1435:                   </button>
1436:                 )}
1437:                 {selectedOrder.status === "ACCEPTED" && (
1438:                   <button
1439:                     type="button"
1440:                     disabled={updatingOrderId === selectedOrder.id}
1441:                     onClick={() => handleUpdateStatus(selectedOrder.id, "PREPARING")}
1442:                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
1443:                   >
1444:                     Enviar a Cocina
1445:                   </button>
1446:                 )}
1447:                 {selectedOrder.status === "PREPARING" && (
1448:                   <button
1449:                     type="button"
1450:                     disabled={updatingOrderId === selectedOrder.id}
1451:                     onClick={() => handleUpdateStatus(selectedOrder.id, "READY")}
1452:                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
1453:                   >
1454:                     Marcar Listo
1455:                   </button>
1456:                 )}
1457:                 {selectedOrder.status === "READY" && (
1458:                   <button
1459:                     type="button"
1460:                     disabled={updatingOrderId === selectedOrder.id}
1461:                     onClick={() => handleUpdateStatus(selectedOrder.id, "DELIVERED")}
1462:                     className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
1463:                   >
1464:                     {isOrderPaid(selectedOrder) ? "Marcar Entregado" : "Cobrar y Entregar"}
1465:                   </button>
1466:                 )}
1467:               </div>
1468:             </div>
1469:           </div>
1470:         </div>
1471:       )}
1472: 
1473:       {/* ========================================================================= */}
1474:       {/* MODAL DE COBRO / PAGO DE PEDIDO (Efectivo siempre visible y otros 8 métodos) */}
1475:       {/* ========================================================================= */}
1476:       {pendingPayOrder && (
1477:         <div className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center p-4">
1478:           <div className="bg-white border border-neutral-200 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden text-neutral-900 animate-in fade-in zoom-in-95 duration-150">
1479:             <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/50">
1480:               <div>
1481:                 <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
1482:                   <DollarSign className="w-5 h-5 text-amber-600" />
1483:                   <span>Cobrar Pedido #{pendingPayOrder.orderNumber}</span>
1484:                 </h3>
1485:                 <p className="text-xs text-neutral-500">
1486:                   {deliverOnPay
1487:                     ? "Registra el pago para poder marcar el pedido como entregado"
1488:                     : "Selecciona el método de pago del pedido"}
1489:                 </p>
1490:               </div>
1491:               <button
1492:                 type="button"
1493:                 onClick={() => {
1494:                   setPendingPayOrder(null);
1495:                   setDeliverOnPay(false);
1496:                 }}
1497:                 className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
1498:               >
1499:                 <X className="w-5 h-5" />
1500:               </button>
1501:             </div>
1502: 
1503:             <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
1504:               {payError && (
1505:                 <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
1506:                   <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
1507:                   <span>{payError}</span>
1508:                 </div>
1509:               )}
1510: 
1511:               {/* Total a Cobrar */}
1512:               <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
1513:                 <div>
1514:                   <div className="text-xs text-neutral-500">Total a Pagar:</div>
1515:                   <div className="text-xs text-neutral-400">
1516:                     {pendingPayOrder.items.length} {pendingPayOrder.items.length === 1 ? "platillo" : "platillos"}
1517:                     {pendingOrderIsDelivery(pendingPayOrder) && " • con envío"}
1518:                   </div>
1519:                 </div>
1520:                 <div className="text-2xl font-bold font-mono text-neutral-900">
1521:                   {formatCentsToMxn(pendingPayOrder.total)}
1522:                 </div>
1523:               </div>
1524: 
1525:               {/* Selector de Método de Pago con variante cleanPos */}
1526:               <PaymentMethodSelector
1527:                 selectedMethod={payMethod}
1528:                 onSelectMethod={setPayMethod}
1529:                 totalCents={pendingPayOrder.total}
1530:                 cashReceivedInput={cashReceivedInput}
1531:                 onCashReceivedChange={setCashReceivedInput}
1532:                 compact={false}
1533:                 variant="cleanPos"
1534:               />
1535:             </div>
1536: 
1537:             <div className="p-4 border-t border-neutral-200 bg-neutral-50/50 flex items-center justify-between gap-3">
1538:               <button
1539:                 type="button"
1540:                 onClick={() => {
1541:                   setPendingPayOrder(null);
1542:                   setDeliverOnPay(false);
1543:                 }}
1544:                 className="px-4 py-2.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
1545:               >
1546:                 Cancelar
1547:               </button>
1548: 
1549:               <button
1550:                 type="button"
1551:                 disabled={payProcessing}
1552:                 onClick={handleConfirmPayment}
1553:                 className="flex-1 py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
1554:               >
1555:                 {payProcessing ? (
1556:                   <span>Procesando pago...</span>
1557:                 ) : (
1558:                   <>
1559:                     <CheckCircle2 className="w-4 h-4" />
1560:                     <span>{deliverOnPay ? "Cobrar y Entregar Pedido" : "Confirmar Pago"}</span>
1561:                   </>
1562:                 )}
1563:               </button>
1564:             </div>
1565:           </div>
1566:         </div>
1567:       )}
1568: 
1569:       {/* ========================================================================= */}
1570:       {/* MODAL PARA AGREGAR PRODUCTOS A LA COMANDA */}
1571:       {/* ========================================================================= */}
1572:       {isAddProductModalOpen && selectedOrder && (
1573:         <div className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-sm flex items-center justify-center p-4">
1574:           <div className="bg-white border border-neutral-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden text-neutral-900 animate-in fade-in zoom-in-95 duration-150">
1575:             <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/50">
1576:               <div>
1577:                 <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
1578:                   <Plus className="w-5 h-5 text-amber-600" />
1579:                   <span>Agregar Platillo a Pedido #{selectedOrder.orderNumber}</span>
1580:                 </h3>
1581:                 <p className="text-xs text-neutral-500">
1582:                   Selecciona del catálogo los productos a añadir a esta comanda
1583:                 </p>
1584:               </div>
1585:               <button
1586:                 type="button"
1587:                 onClick={() => setIsAddProductModalOpen(false)}
1588:                 className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
1589:               >
1590:                 <X className="w-5 h-5" />
1591:               </button>
1592:             </div>
1593: 
1594:             <div className="flex-1 overflow-hidden p-4 bg-neutral-50/30">
1595:               <ProductPicker
1596:                 categories={menuCategories}
1597:                 products={menuProducts}
1598:                 selectedCategory={selectedMenuCategory}
1599:                 onSelectCategory={setSelectedMenuCategory}
The above content does NOT show the entire file contents. If you need to view any lines of the file which were not shown to complete your task, call this tool again to view those lines.
