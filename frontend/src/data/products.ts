import type { Product } from '../types/product';

// Dữ liệu minh họa giao diện. Khi API catalog sẵn sàng, thay nguồn này bằng catalogService.
export const demoProducts: Product[] = [
  { id:'p1', name:'MacBook Air 13 inch M4', brand:'Apple', category:'Laptop', price:27990000, image:'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=900&q=85', description:'Laptop mỏng nhẹ dành cho học tập và công việc.', stock:12, tag:'Nổi bật' },
  { id:'p2', name:'iPhone 16 128GB', brand:'Apple', category:'Điện thoại', price:21990000, image:'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?w=900&q=85', description:'Điện thoại thông minh với hiệu năng mạnh mẽ.', stock:8 },
  { id:'p3', name:'Tai nghe WH-1000XM5', brand:'Sony', category:'Âm thanh', price:6990000, image:'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=900&q=85', description:'Tai nghe không dây chống ồn chủ động.', stock:20, tag:'Bán chạy' },
  { id:'p4', name:'Bàn phím cơ Keychron K2', brand:'Keychron', category:'Phụ kiện', price:2190000, image:'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=900&q=85', description:'Bàn phím cơ nhỏ gọn cho góc làm việc.', stock:16 },
  { id:'p5', name:'iPad Air 11 inch M3', brand:'Apple', category:'Máy tính bảng', price:16990000, image:'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=900&q=85', description:'Máy tính bảng phục vụ học tập và giải trí.', stock:10 },
  { id:'p6', name:'Chuột Logitech MX Master 3S', brand:'Logitech', category:'Phụ kiện', price:2290000, image:'https://images.unsplash.com/photo-1527814050087-3793815479db?w=900&q=85', description:'Chuột không dây tiện dụng cho công việc.', stock:25 },
  { id:'p7', name:'Màn hình LG UltraWide 29 inch', brand:'LG', category:'Màn hình', price:5890000, image:'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=900&q=85', description:'Màn hình rộng cho đa nhiệm.', stock:7 },
  { id:'p8', name:'Loa Bluetooth JBL Flip 6', brand:'JBL', category:'Âm thanh', price:2490000, image:'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=900&q=85', description:'Loa di động cho nhu cầu nghe nhạc hằng ngày.', stock:18 }
];
